import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados.js';
import { crearFlujoResultadosCuestionario } from '../services/flujoResultadosCuestionario.js';
import { crearServicioResultados } from '../services/resultadosCuestionarioService.js';
import { reducirSecuencia } from '../services/secuenciaCuestionario.js';
import { vigilarTiempoIntento } from '../services/tiempoIntento.js';
import { crearConfirmacionMock, crearIntentoMock } from './fixtures/cuestionarioSecuencial.mjs';

function diferida() {
  let resolver, rechazar;
  const promesa = new Promise((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}

function preparar(opciones = {}) {
  let reloj = 10_000;
  const intento = crearIntentoMock();
  intento.data.tiempoLimiteSegundos = opciones.limite === undefined ? 300 : opciones.limite;
  const responder = mock.fn(async (_id, cuerpo) =>
    crearConfirmacionMock(
      intento,
      intento.data.preguntas.findIndex((p) => p.id === cuerpo.preguntaId),
    ),
  );
  const finalizar = mock.fn(async () => resultado());
  const flujo = crearCuestionarioConResultados({
    intento,
    responder,
    finalizar,
    cuestionarioId: 8,
    ahora: () => reloj,
    ...opciones,
  });
  return {
    flujo,
    intento,
    responder,
    finalizar,
    tiempo: (ms) => {
      reloj = ms;
    },
    vencer() {
      reloj = 310_000;
      flujo.verificarTiempo();
    },
  };
}

function resultado() {
  return { intentoId: 91, aciertos: 2, totalPreguntas: 5, calificacion: 2.8, aprobado: false };
}

test('BUG-01: sin tiempo recibido usa una referencia local de 300s sin atribuirla al servidor', () => {
  let reloj = 0;
  const flujo = crearCuestionarioConResultados({
    intento: crearIntentoMock(),
    responder: mock.fn(),
    ahora: () => reloj,
  });
  assert.equal(flujo.obtenerEstado().tiempo.origen, 'requisito-300s');
  reloj = 300_000;
  flujo.verificarTiempo();
  assert.equal(flujo.obtenerEstado().fase, 'vencido');
});

test('BUG-01: permanece activo hasta 299999 ms y vence exactamente a los 300 segundos', async () => {
  const p = preparar();
  p.tiempo(309_999);
  p.flujo.seleccionar(100);
  assert.equal(p.flujo.obtenerEstado().fase, 'pregunta');
  p.tiempo(310_000);
  await p.flujo.enviar();
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  assert.equal(p.responder.mock.callCount(), 0);
});

test('BUG-01: utiliza el límite del backend para otros cuestionarios', () => {
  const p = preparar({ limite: 45 });
  p.tiempo(54_999);
  p.flujo.verificarTiempo();
  assert.equal(p.flujo.obtenerEstado().fase, 'pregunta');
  p.tiempo(55_000);
  p.flujo.verificarTiempo();
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  assert.equal(p.flujo.obtenerEstado().tiempo.origen, 'backend');
});

for (const limite of [null, 0, -1, '300', NaN, Infinity, {}, Number.MAX_VALUE]) {
  test(`BUG-01: tiempo inválido ${String(limite)} usa los 300s del requisito sin simular fecha oficial`, () => {
    const p = preparar({ limite });
    assert.equal(p.flujo.obtenerEstado().tiempo.origen, 'requisito-300s');
    assert.equal(p.flujo.obtenerEstado().tiempo.tiempoLimiteSegundos, 300);
    p.vencer();
    assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  });
}

test('BUG-01: referencia previa al POST incluye latencia y no se reinicia al suscribirse', () => {
  const p = preparar({ referenciaLocalMs: -290_000 });
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  const referencia = p.flujo.obtenerEstado().tiempo;
  const cancelar = p.flujo.suscribir(() => {});
  cancelar();
  assert.equal(p.flujo.obtenerEstado().tiempo, referencia);
  assert.equal(referencia.inicioLocalMs, -290_000);
});

test('BUG-01: bloquea selección, envío, avance y transiciones obsoletas tras vencer', async () => {
  const p = preparar();
  p.flujo.seleccionar(100);
  p.vencer();
  const vencido = p.flujo.obtenerEstado();
  p.flujo.seleccionar(101);
  p.flujo.siguiente();
  await p.flujo.enviar();
  assert.equal(p.flujo.obtenerEstado(), vencido);
  for (const accion of [
    { tipo: 'confirmar', payload: crearConfirmacionMock(p.intento, 0) },
    { tipo: 'enviar' },
    { tipo: 'siguiente' },
    { tipo: 'seleccionar', id: 101 },
  ]) {
    assert.equal(reducirSecuencia(vencido, accion), vencido);
  }
  assert.equal(p.responder.mock.callCount(), 0);
});

test('BUG-01: vuelve de segundo plano con reloj actual, sin ticks, y libera recursos', () => {
  const p = preparar();
  let evento,
    tick,
    removidas = 0,
    canceladas = 0;
  const app = {
    addEventListener: (nombre, listener) => {
      assert.equal(nombre, 'change');
      evento = listener;
      return { remove: () => removidas++ };
    },
  };
  const cancelar = vigilarTiempoIntento(p.flujo, app, {
    programar: (callback) => {
      tick = callback;
      return 7;
    },
    cancelar: (id) => {
      assert.equal(id, 7);
      canceladas++;
    },
  });
  evento('background');
  p.tiempo(500_000);
  evento('active');
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  tick();
  cancelar();
  assert.equal(removidas, 1);
  assert.equal(canceladas, 1);
  const nuevaLimpieza = vigilarTiempoIntento(p.flujo, app, {
    programar: () => 7,
    cancelar: () => {},
  });
  assert.equal(p.flujo.obtenerEstado().tiempo.inicioLocalMs, 10_000);
  nuevaLimpieza();
});

test('BUG-01: el temporizador notifica vencimiento y permite desuscripción', () => {
  const p = preparar();
  let tick;
  const notificar = mock.fn();
  const desuscribir = p.flujo.suscribir(notificar);
  const limpiar = vigilarTiempoIntento(
    p.flujo,
    { addEventListener: () => ({ remove() {} }) },
    {
      programar: (callback) => {
        tick = callback;
      },
      cancelar() {},
    },
  );
  p.tiempo(310_000);
  tick();
  assert.equal(notificar.mock.callCount(), 1);
  tick();
  assert.equal(notificar.mock.callCount(), 1);
  desuscribir();
  p.flujo.abrirRecuperacion();
  assert.equal(notificar.mock.callCount(), 1);
  limpiar();
});

for (const fallo of [false, true]) {
  test(`BUG-01: envío pendiente al vencer ${fallo ? 'falla con incertidumbre' : 'confirma sin avanzar'}`, async () => {
    const pendiente = diferida();
    const responder = mock.fn(() => pendiente.promesa);
    const p = preparar({ responder });
    p.flujo.seleccionar(100);
    const envio = p.flujo.enviar();
    assert.equal(envio, p.flujo.enviar());
    await Promise.resolve();
    p.vencer();
    p.flujo.abrirRecuperacion();
    assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
    assert.equal(p.flujo.obtenerEstado().envioPendiente, true);
    assert.equal(p.flujo.obtenerFlujoResultados(), null);
    if (fallo) pendiente.rechazar(new Error('red'));
    else pendiente.resolver(crearConfirmacionMock(p.intento, 0));
    await envio;
    assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
    assert.equal(p.flujo.obtenerEstado().envioPendiente, false);
    assert.equal(p.flujo.obtenerEstado().indice, 0);
    assert.equal(p.flujo.obtenerEstado().confirmadas, fallo ? 0 : 1);
    await p.flujo.enviar();
    assert.equal(responder.mock.callCount(), 1);
    assert.equal(p.finalizar.mock.callCount(), 0);
    p.flujo.abrirRecuperacion();
    assert.ok(p.flujo.obtenerFlujoResultados());
  });
}

test('BUG-01: si vence antes de salir la microtarea no envía el POST', async () => {
  const p = preparar();
  p.flujo.seleccionar(100);
  const envio = p.flujo.enviar();
  p.vencer();
  await envio;
  assert.equal(p.responder.mock.callCount(), 0);
  assert.equal(p.flujo.obtenerEstado().envioPendiente, false);
});

test('BUG-01: confirmación inválida llegada al vencer no desbloquea ni inventa respuestas', async () => {
  const pendiente = diferida();
  const p = preparar({ responder: () => pendiente.promesa });
  p.flujo.seleccionar(100);
  const envio = p.flujo.enviar();
  await Promise.resolve();
  p.vencer();
  pendiente.resolver(null);
  await envio;
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  assert.equal(p.flujo.obtenerEstado().envioPendiente, false);
  assert.equal(p.flujo.obtenerEstado().confirmadas, 0);
  assert.match(p.flujo.obtenerEstado().error, /confirmación/);
});

test('BUG-01: vencer después de confirmar impide mostrar una pregunta nueva', async () => {
  const p = preparar();
  p.flujo.seleccionar(100);
  await p.flujo.enviar();
  p.tiempo(310_000);
  p.flujo.siguiente();
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  assert.equal(p.flujo.obtenerEstado().indice, 0);
});

test('BUG-01: la recuperación reutiliza una sola instancia Q-17 y finaliza solo por acción explícita', async () => {
  const p = preparar();
  p.vencer();
  p.flujo.abrirRecuperacion();
  const q17 = p.flujo.obtenerFlujoResultados();
  assert.equal(q17, p.flujo.obtenerFlujoResultados());
  assert.equal(p.finalizar.mock.callCount(), 0);
  const cierre = q17.finalizar();
  assert.equal(cierre, q17.finalizar());
  await cierre;
  await q17.finalizar();
  p.flujo.verificarTiempo();
  assert.equal(p.finalizar.mock.callCount(), 1);
  assert.equal(q17.obtenerEstado().resultado.puntajeTexto, '2.8');
  assert.equal(p.flujo.obtenerEstado().fase, 'recuperacion');
});

function servicioHistorial(registros) {
  const get = mock.fn(async () => ({ data: { status: 'success', data: registros } }));
  const post = mock.fn();
  return { get, post, servicio: crearServicioResultados({ get, post }) };
}

test('BUG-01: recupera el resultado oficial del mismo intento, incluso si otra nota es vigente', async () => {
  const h = servicioHistorial([
    { id: 92, aciertos: 5, calificacion: 7, aprobado: true, esNotaVigente: true },
    { id: 91, aciertos: 2, calificacion: 2.8, aprobado: false, esNotaVigente: false },
  ]);
  const p = preparar({ consultarHistorial: h.servicio.consultarResultadoHistorico });
  p.vencer();
  p.flujo.abrirRecuperacion();
  const q17 = p.flujo.obtenerFlujoResultados();
  await q17.consultarResultadoOficial();
  await q17.finalizar();
  assert.equal(q17.obtenerEstado().resultado.aciertosTexto, '2/5');
  assert.equal(q17.obtenerEstado().resultado.aprobado, false);
  assert.equal(p.finalizar.mock.callCount(), 0);
  assert.deepEqual(h.get.mock.calls[0].arguments, ['/cuestionarios/8/historial']);
  assert.equal(h.post.mock.callCount(), 0);
});

for (const registros of [
  [],
  [{ id: 92, aciertos: 5, calificacion: 7, aprobado: true }],
  [{ id: 91, aciertos: null, calificacion: null, aprobado: null }],
]) {
  test('BUG-01: historial sin resultado válido no afirma que el intento esté finalizado', async () => {
    const h = servicioHistorial(registros);
    const p = preparar({ consultarHistorial: h.servicio.consultarResultadoHistorico });
    p.vencer();
    p.flujo.abrirRecuperacion();
    const q17 = p.flujo.obtenerFlujoResultados();
    await q17.consultarResultadoOficial();
    assert.equal(q17.obtenerEstado().resultado, null);
    assert.equal(q17.obtenerEstado().finalizacionIniciada, false);
    assert.match(q17.obtenerEstado().avisoConsulta, /no confirma su estado/);
    assert.equal(p.finalizar.mock.callCount(), 0);
  });
}

test('BUG-01: fallo de red de recuperación permite reintentar solo GET y bloquea operaciones concurrentes', async () => {
  const pendiente = diferida();
  let llamadas = 0;
  const p = preparar({
    consultarHistorial: () => {
      llamadas++;
      return llamadas === 1 ? pendiente.promesa : resultado();
    },
  });
  p.vencer();
  p.flujo.abrirRecuperacion();
  const q17 = p.flujo.obtenerFlujoResultados();
  const consulta = q17.consultarResultadoOficial();
  assert.equal(consulta, q17.consultarResultadoOficial());
  await q17.finalizar();
  assert.equal(p.finalizar.mock.callCount(), 0);
  pendiente.rechazar(new Error('red'));
  await consulta;
  assert.equal(q17.obtenerEstado().resultado, null);
  assert.match(q17.obtenerEstado().errorConsulta, /conexión/);
  await q17.consultarResultadoOficial();
  assert.equal(llamadas, 2);
  assert.equal(q17.obtenerEstado().fase, 'resultado');
});

test('BUG-01: una finalización incierta solo se recupera con GET, sin otro POST', async () => {
  const finalizar = mock.fn(async () => {
    throw new Error('respuesta perdida');
  });
  const p = preparar({ finalizar, consultarHistorial: async () => resultado() });
  p.vencer();
  p.flujo.abrirRecuperacion();
  const q17 = p.flujo.obtenerFlujoResultados();
  await q17.finalizar();
  await q17.finalizar();
  assert.equal(q17.obtenerEstado().fase, 'error');
  await q17.consultarResultadoOficial();
  await q17.finalizar();
  assert.equal(q17.obtenerEstado().fase, 'resultado');
  assert.equal(finalizar.mock.callCount(), 1);
});

test('BUG-01: intento ya finalizado puede consultar historial sin ninguna finalización nueva', async () => {
  const finalizar = mock.fn();
  const q17 = crearFlujoResultadosCuestionario({
    intentoId: 91,
    leccionId: 27,
    intentoYaFinalizado: true,
    finalizar,
    consultarResultado: async () => resultado(),
  });
  await q17.finalizar();
  await q17.consultarResultadoOficial();
  assert.equal(q17.obtenerEstado().fase, 'resultado');
  assert.equal(finalizar.mock.callCount(), 0);
});

test('BUG-01: historial con contrato inválido no fabrica resultados', async () => {
  for (const registros of [
    {},
    [{ id: 91, aciertos: '2', calificacion: 2.8, aprobado: false }],
    [{ id: 91 }, { id: 91 }],
  ]) {
    const h = servicioHistorial(registros);
    await assert.rejects(h.servicio.consultarResultadoHistorico(8, 91, 5), {
      code: 'Q17_CONTRATO_INVALIDO',
    });
  }
});

test('BUG-01: no permite abrir recuperación antes de vencer ni altera un intento completado', async () => {
  const p = preparar();
  p.flujo.abrirRecuperacion();
  assert.equal(p.flujo.obtenerEstado().fase, 'pregunta');
  for (const pregunta of p.intento.data.preguntas) {
    p.flujo.seleccionar(pregunta.opciones[0].id);
    await p.flujo.enviar();
    p.flujo.siguiente();
  }
  const completo = p.flujo.obtenerEstado();
  p.vencer();
  assert.equal(p.flujo.obtenerEstado(), completo);
  assert.ok(p.flujo.obtenerFlujoResultados());
});
