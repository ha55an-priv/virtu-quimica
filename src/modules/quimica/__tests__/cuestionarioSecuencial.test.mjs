import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados.js';
import { crearFlujoCuestionarioSecuencial } from '../services/flujoCuestionarioSecuencial.js';
import {
  crearEstadoSecuencia,
  obtenerPreguntaActual,
  validarIntentoSecuencial,
} from '../services/secuenciaCuestionario.js';
import { crearConfirmacionMock, crearIntentoMock } from './fixtures/cuestionarioSecuencial.mjs';

test('BUG-01: a los 300 segundos bloquea el intento y permite recuperación explícita con Q-17', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const intento = crearIntentoMock();
  intento.data.tiempoLimiteSegundos = 300;
  const responder = mock.fn();
  const finalizar = mock.fn();
  const flujo = crearCuestionarioConResultados({ intento, responder, finalizar });

  t.mock.timers.tick(300_000);
  flujo.verificarTiempo();

  assert.equal(flujo.obtenerEstado().fase, 'vencido');
  assert.equal(flujo.obtenerFlujoResultados(), null);
  flujo.abrirRecuperacion();
  assert.ok(flujo.obtenerFlujoResultados());
  assert.equal(responder.mock.callCount(), 0);
  assert.equal(finalizar.mock.callCount(), 0);
});

function preparar(cambios = {}) {
  const intento = crearIntentoMock();
  const responder = mock.fn(async (_id, cuerpo) =>
    crearConfirmacionMock(
      intento,
      intento.data.preguntas.findIndex((p) => p.id === cuerpo.preguntaId),
    ),
  );
  return {
    intento,
    responder,
    flujo: crearFlujoCuestionarioSecuencial({ intento, responder, ...cambios }),
  };
}

async function confirmar(flujo) {
  flujo.seleccionar(obtenerPreguntaActual(flujo.obtenerEstado()).opciones[0].id);
  await flujo.enviar();
}

function diferida() {
  let resolver;
  const promesa = new Promise((resolve) => {
    resolver = resolve;
  });
  return { promesa, resolver };
}

test('inicia en la primera pregunta, sin selección ni confirmación inventada', () => {
  const { flujo } = preparar();
  const estado = flujo.obtenerEstado();
  assert.equal(estado.indice, 0);
  assert.equal(obtenerPreguntaActual(estado).id, 51);
  assert.equal(estado.seleccionId, null);
  assert.equal(estado.confirmacion, null);
  assert.equal(estado.confirmadas, 0);
});

test('conserva cinco preguntas, cuatro alternativas y el orden recibido sin ordenar por id u orden', () => {
  const { intento, flujo } = preparar();
  const preguntas = flujo.obtenerEstado().intento.preguntas;
  assert.deepEqual(
    preguntas.map((p) => p.id),
    [51, 13, 42, 8, 29],
  );
  assert.ok(preguntas.every((p) => p.opciones.length === 4));
  assert.deepEqual(preguntas[0].opciones, intento.data.preguntas[0].opciones);
});

test('rechaza ausencia de intento y envelopes inválidos sin crear preguntas', () => {
  for (const payload of [undefined, null, {}, { status: 'error', data: crearIntentoMock().data }]) {
    const estado = crearEstadoSecuencia(payload);
    assert.equal(estado.fase, 'error');
    assert.equal(obtenerPreguntaActual(estado), null);
  }
});

test('reporta cantidades distintas o listas incompletas en lugar de completar cinco preguntas', () => {
  for (const cambios of [
    { totalPreguntas: 4 },
    { totalPreguntas: '5' },
    { preguntas: crearIntentoMock().data.preguntas.slice(0, 1) },
    { preguntas: [] },
  ]) {
    const intento = crearIntentoMock();
    Object.assign(intento.data, cambios);
    assert.equal(crearEstadoSecuencia(intento).fase, 'error');
  }
});

test('rechaza ids inválidos o duplicados y alternativas que no sean cuatro', () => {
  for (const mutar of [
    (p) => {
      p.data.intentoId = 0;
    },
    (p) => {
      p.data.leccion.id = '27';
    },
    (p) => {
      p.data.preguntas[1].id = 51;
    },
    (p) => {
      p.data.preguntas[0].opciones.pop();
    },
    (p) => {
      p.data.preguntas[0].opciones[1].id = 100;
    },
    (p) => {
      p.data.preguntas[0].opciones[0].texto = '';
    },
  ]) {
    const intento = crearIntentoMock();
    mutar(intento);
    assert.equal(crearEstadoSecuencia(intento).fase, 'error');
  }
});

test('no copia corrección ni soluciones anticipadas y no muta el intento original', () => {
  const intento = crearIntentoMock();
  intento.data.preguntas[0].solucion = 'No mostrar antes de enviar';
  intento.data.preguntas[0].opciones[0].esCorrecta = true;
  const antes = structuredClone(intento);
  const validado = validarIntentoSecuencial(intento);
  assert.equal(validado.preguntas[0].solucion, undefined);
  assert.equal(validado.preguntas[0].opciones[0].esCorrecta, undefined);
  assert.deepEqual(intento, antes);
  assert.ok(Object.isFrozen(validado.preguntas[0].opciones[0]));
});

test('permite seleccionar solo una alternativa existente de la pregunta visible', () => {
  const { flujo } = preparar();
  flujo.seleccionar(101);
  assert.equal(flujo.obtenerEstado().seleccionId, 101);
  flujo.seleccionar(110);
  assert.equal(flujo.obtenerEstado().seleccionId, 101);
});

test('bloquea envío sin selección y no llama al transporte al montar', async () => {
  const { flujo, responder } = preparar();
  await flujo.enviar();
  assert.equal(responder.mock.callCount(), 0);
  assert.equal(flujo.obtenerEstado().fase, 'pregunta');
});

test('no permite saltar antes de confirmar', () => {
  const { flujo } = preparar();
  flujo.siguiente(4);
  flujo.seleccionar(100);
  flujo.siguiente(4);
  assert.equal(flujo.obtenerEstado().indice, 0);
});

test('envía exactamente intento, pregunta y alternativa seleccionados', async () => {
  const { flujo, responder } = preparar();
  flujo.seleccionar(100);
  const solicitud = flujo.enviar();
  assert.equal(flujo.obtenerEstado().fase, 'enviando');
  assert.equal(flujo.obtenerEstado().confirmacion, null);
  await solicitud;
  assert.deepEqual(responder.mock.calls[0].arguments, [
    91,
    { preguntaId: 51, opcionSeleccionadaId: 100 },
  ]);
  assert.equal(flujo.obtenerEstado().fase, 'confirmada');
  assert.equal(flujo.obtenerEstado().confirmadas, 1);
});

test('muestra únicamente retroalimentación recibida después de confirmar', async () => {
  const { flujo, intento } = preparar();
  await confirmar(flujo);
  const feedback = flujo.obtenerEstado().confirmacion;
  assert.equal(feedback.esCorrecta, false);
  assert.equal(feedback.explicacion, crearConfirmacionMock(intento, 0).data.explicacion);
  assert.equal(feedback.opcionCorrectaId, 101);
});

test('bloquea cambios y avance mientras está enviando', async () => {
  const intento = crearIntentoMock(),
    espera = diferida();
  const { flujo } = preparar({ intento, responder: () => espera.promesa });
  flujo.seleccionar(100);
  const solicitud = flujo.enviar();
  flujo.seleccionar(101);
  flujo.siguiente();
  assert.equal(flujo.obtenerEstado().seleccionId, 100);
  assert.equal(flujo.obtenerEstado().indice, 0);
  espera.resolver(crearConfirmacionMock(intento, 0));
  await solicitud;
});

test('doble pulsación y envío posterior a confirmación comparten una petición', async () => {
  const { flujo, responder } = preparar();
  flujo.seleccionar(100);
  const primera = flujo.enviar();
  assert.equal(flujo.enviar(), primera);
  await primera;
  await flujo.enviar();
  assert.equal(responder.mock.callCount(), 1);
});

test('una respuesta confirmada no se modifica', async () => {
  const { flujo } = preparar();
  await confirmar(flujo);
  flujo.seleccionar(101);
  assert.equal(flujo.obtenerEstado().seleccionId, 100);
});

test('Siguiente avanza exactamente una posición y limpia selección y feedback', async () => {
  const { flujo } = preparar();
  await confirmar(flujo);
  flujo.siguiente(4);
  flujo.siguiente(4);
  assert.equal(flujo.obtenerEstado().indice, 1);
  assert.equal(obtenerPreguntaActual(flujo.obtenerEstado()).id, 13);
  assert.equal(flujo.obtenerEstado().seleccionId, null);
  assert.equal(flujo.obtenerEstado().confirmacion, null);
});

test('completa las cinco en orden sin avanzar automáticamente sobre la retroalimentación final', async () => {
  const { flujo, responder } = preparar();
  for (let i = 0; i < 5; i++) {
    assert.equal(flujo.obtenerEstado().indice, i);
    await confirmar(flujo);
    assert.equal(flujo.obtenerEstado().confirmadas, i + 1);
    if (i < 4) flujo.siguiente();
  }
  assert.equal(flujo.obtenerEstado().fase, 'confirmada');
  flujo.siguiente();
  assert.equal(flujo.obtenerEstado().fase, 'completado');
  flujo.siguiente();
  await flujo.enviar();
  assert.equal(responder.mock.callCount(), 5);
});

for (const status of [400, 401, 403, 409, 500]) {
  test(`HTTP ${status}: no confirma, no avanza y no reenvía`, async () => {
    const responder = mock.fn(async () => {
      throw Object.assign(new Error('Mock HTTP'), { response: { status } });
    });
    const { flujo } = preparar({ responder });
    await confirmar(flujo);
    await flujo.enviar();
    flujo.siguiente();
    flujo.seleccionar(101);
    assert.equal(responder.mock.callCount(), 1);
    assert.equal(flujo.obtenerEstado().fase, 'incierto');
    assert.equal(flujo.obtenerEstado().confirmadas, 0);
    assert.equal(flujo.obtenerEstado().confirmacion, null);
    assert.equal(flujo.obtenerEstado().indice, 0);
  });
}

for (const code of ['ERR_NETWORK', 'ECONNABORTED']) {
  test(`${code}: mantiene incertidumbre sin inventar confirmaciones`, async () => {
    const responder = mock.fn(async () => {
      throw Object.assign(new Error('Mock conexión'), { code });
    });
    const { flujo } = preparar({ responder });
    await confirmar(flujo);
    await flujo.enviar();
    assert.equal(flujo.obtenerEstado().fase, 'incierto');
    assert.equal(flujo.obtenerEstado().confirmacion, null);
    assert.equal(responder.mock.callCount(), 1);
  });
}

test('respuesta inválida, pregunta distinta o conteo inesperado bloquean el flujo', async () => {
  const intento = crearIntentoMock();
  for (const respuesta of [
    null,
    {},
    { status: 'error' },
    crearConfirmacionMock(intento, 0, { preguntaId: 13 }),
    crearConfirmacionMock(intento, 0, { totalPreguntas: 6 }),
    crearConfirmacionMock(intento, 0, { respuestasConfirmadas: 2 }),
    crearConfirmacionMock(intento, 0, { esCorrecta: 'true' }),
    crearConfirmacionMock(intento, 0, { opcionCorrectaId: 999 }),
    crearConfirmacionMock(intento, 0, { explicacion: 9 }),
  ]) {
    const { flujo } = preparar({ responder: async () => respuesta });
    await confirmar(flujo);
    assert.equal(flujo.obtenerEstado().fase, 'incierto');
    assert.equal(flujo.obtenerEstado().confirmadas, 0);
  }
});

test('corrección y explicación ausentes no se deducen de la alternativa elegida', async () => {
  const intento = crearIntentoMock();
  const { flujo } = preparar({
    responder: async () =>
      crearConfirmacionMock(intento, 0, {
        esCorrecta: undefined,
        opcionCorrectaId: undefined,
        explicacion: undefined,
      }),
  });
  await confirmar(flujo);
  assert.equal(flujo.obtenerEstado().fase, 'confirmada');
  assert.equal(flujo.obtenerEstado().confirmacion.esCorrecta, undefined);
  assert.equal(flujo.obtenerEstado().confirmacion.opcionCorrectaId, undefined);
});

test('sin servicio Q-15 inyectado no permite enviar ni fabricar respuestas', async () => {
  const { flujo } = preparar({ responder: undefined });
  flujo.seleccionar(100);
  await flujo.enviar();
  assert.equal(flujo.obtenerEstado().fase, 'error');
  assert.equal(flujo.obtenerEstado().confirmadas, 0);
});

test('snapshots estables, inmutables y suscripción cancelable', async () => {
  const { flujo } = preparar();
  const listener = mock.fn();
  assert.equal(flujo.obtenerEstado(), flujo.obtenerEstado());
  const cancelar = flujo.suscribir(listener);
  flujo.seleccionar(100);
  assert.equal(listener.mock.callCount(), 1);
  cancelar();
  await flujo.enviar();
  assert.equal(listener.mock.callCount(), 1);
  assert.ok(Object.isFrozen(flujo.obtenerEstado()));
});

test('integración real con Q-17: Ver resultados inicia un único cierre automático tras cinco confirmaciones', async () => {
  const intento = crearIntentoMock();
  let confirmadas = 0;
  const finalizar = mock.fn(async (id) => ({
    intentoId: id,
    aciertos: 4,
    totalPreguntas: 5,
    calificacion: 6,
    aprobado: true,
  }));
  const fresco = { id: 27, estadoEstudiante: 'ESTUDIADO' };
  const consultarLeccion = mock.fn(async () => fresco);
  const flujo = crearCuestionarioConResultados({
    intento,
    responder: async () => crearConfirmacionMock(intento, confirmadas++),
    finalizar,
    consultarLeccion,
  });
  for (let i = 0; i < 5; i++) {
    assert.equal(flujo.obtenerFlujoResultados(), null);
    await confirmar(flujo);
    assert.equal(flujo.obtenerFlujoResultados(), null);
    flujo.siguiente();
  }
  const resultado = flujo.obtenerFlujoResultados();
  assert.equal(resultado, flujo.obtenerFlujoResultados());
  assert.equal(resultado.obtenerEstado().fase, 'finalizando');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resultado.obtenerEstado().resultado.aciertos, 4);
  assert.equal(finalizar.mock.callCount(), 1);
  await Promise.all([resultado.finalizar(), resultado.finalizar()]);
  assert.equal(finalizar.mock.callCount(), 1);
  assert.deepEqual(finalizar.mock.calls[0].arguments, [91]);
  const volver = mock.fn();
  await resultado.volverALeccion(volver);
  assert.deepEqual(consultarLeccion.mock.calls[0].arguments, [27]);
  assert.equal(volver.mock.calls[0].arguments[0], fresco);
});

test('un envío incierto nunca habilita resultados Q-17', async () => {
  const flujo = crearCuestionarioConResultados({
    intento: crearIntentoMock(),
    responder: async () => {
      throw new Error('Mock red');
    },
  });
  await confirmar(flujo);
  flujo.siguiente();
  assert.equal(flujo.obtenerFlujoResultados(), null);
});
