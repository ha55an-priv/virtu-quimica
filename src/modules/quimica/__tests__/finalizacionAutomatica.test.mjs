import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados.js';
import { crearServicioResultados } from '../services/resultadosCuestionarioService.js';
import { crearConfirmacionMock, crearIntentoMock } from './fixtures/cuestionarioSecuencial.mjs';

const ciclo = () => new Promise((resolve) => setImmediate(resolve));

function diferida() {
  let resolver;
  const promesa = new Promise((resolve) => {
    resolver = resolve;
  });
  return { promesa, resolver };
}

function preparar({ post = mock.fn(), responder } = {}) {
  const intento = crearIntentoMock();
  intento.data.tiempoLimiteSegundos = 300;
  let tiempo = 0;
  const get = mock.fn(async () => ({
    data: { status: 'success', data: { id: 27, estadoEstudiante: 'PENDIENTE' } },
  }));
  const servicio = crearServicioResultados({ post, get });
  const flujo = crearCuestionarioConResultados({
    intento,
    responder:
      responder ??
      (async (_id, cuerpo) =>
        crearConfirmacionMock(
          intento,
          intento.data.preguntas.findIndex((p) => p.id === cuerpo.preguntaId),
        )),
    finalizar: servicio.finalizarIntento,
    consultarLeccion: servicio.consultarEstadoLeccion,
    ahora: () => tiempo,
  });
  return {
    flujo,
    intento,
    post,
    get,
    tiempo: (ms) => {
      tiempo = ms;
    },
  };
}

async function confirmar(p, indice) {
  p.flujo.seleccionar(p.intento.data.preguntas[indice].opciones[0].id);
  await p.flujo.enviar();
}

async function completar(p) {
  for (let i = 0; i < 5; i++) {
    await confirmar(p, i);
    p.flujo.siguiente();
  }
}

for (const [aciertos, aprobado, calificacion] of [
  [4, true, 6.25],
  [3, false, 4.25],
]) {
  test(`finalización automática: POST único y resultado oficial ${aciertos}/5 sin cierre manual`, async () => {
    const pendiente = diferida();
    const post = mock.fn(() => pendiente.promesa);
    const p = preparar({ post });
    const estadosVisibles = [];
    p.flujo.suscribir(() => {
      if (p.flujo.obtenerEstado().fase === 'completado')
        estadosVisibles.push(p.flujo.obtenerFlujoResultados().obtenerEstado().fase);
    });
    await completar(p);
    const resultados = p.flujo.obtenerFlujoResultados();
    assert.deepEqual(estadosVisibles, ['finalizando']);
    assert.equal(resultados.obtenerEstado().resultado, null);
    await ciclo();
    assert.equal(post.mock.callCount(), 1);
    assert.deepEqual(post.mock.calls[0].arguments, ['/intentos/91/finalizar']);
    for (let i = 0; i < 3; i++) {
      assert.equal(p.flujo.obtenerFlujoResultados(), resultados);
      p.flujo.siguiente();
      p.flujo.verificarTiempo();
    }
    pendiente.resolver({
      data: {
        status: 'success',
        data: { intentoId: 91, totalPreguntas: 5, aciertos, aprobado, calificacion },
      },
    });
    await ciclo();
    assert.equal(resultados.obtenerEstado().fase, 'resultado');
    assert.equal(resultados.obtenerEstado().resultado.aciertosTexto, `${aciertos}/5`);
    assert.equal(resultados.obtenerEstado().resultado.calificacion, calificacion);
    assert.equal(resultados.obtenerEstado().resultado.aprobado, aprobado);
    assert.equal(post.mock.callCount(), 1);
    // Llamadas repetidas comparten el cierre ya iniciado; no se usa este método para dispararlo.
    const cierre = resultados.finalizar();
    assert.equal(cierre, resultados.finalizar());
    await cierre;
    assert.equal(post.mock.callCount(), 1);
    const volver = mock.fn();
    await resultados.volverALeccion(volver);
    assert.deepEqual(p.get.mock.calls[0].arguments, ['/lecciones/27', { signal: undefined }]);
    assert.equal(volver.mock.calls[0].arguments[0].estadoEstudiante, 'PENDIENTE');
  });
}

test('finalización automática: espera confirmación quinta y conserva feedback hasta Ver resultados', async () => {
  const quinta = diferida();
  const intento = crearIntentoMock();
  const p = preparar({
    responder: async (_id, cuerpo) => {
      const indice = intento.data.preguntas.findIndex((p) => p.id === cuerpo.preguntaId);
      return indice === 4 ? quinta.promesa : crearConfirmacionMock(intento, indice);
    },
  });
  for (let i = 0; i < 4; i++) {
    await confirmar(p, i);
    p.flujo.siguiente();
  }
  p.flujo.seleccionar(p.intento.data.preguntas[4].opciones[0].id);
  const envio = p.flujo.enviar();
  p.flujo.siguiente();
  await ciclo();
  assert.equal(p.flujo.obtenerEstado().fase, 'enviando');
  assert.equal(p.flujo.obtenerFlujoResultados(), null);
  assert.equal(p.post.mock.callCount(), 0);
  quinta.resolver(crearConfirmacionMock(intento, 4));
  await envio;
  assert.equal(p.flujo.obtenerEstado().confirmadas, 5);
  assert.equal(p.flujo.obtenerEstado().fase, 'confirmada');
  assert.equal(
    p.flujo.obtenerEstado().confirmacion.explicacion,
    'Explicación simulada del servidor',
  );
  assert.equal(p.flujo.obtenerFlujoResultados(), null);
  await ciclo();
  assert.equal(p.post.mock.callCount(), 0);
});

for (const code of ['ERR_NETWORK', 'ECONNABORTED']) {
  test(`finalización automática: ${code} mantiene incertidumbre sin repetir el POST`, async () => {
    const post = mock.fn(async () => {
      throw Object.assign(new Error('red de prueba'), { code });
    });
    const p = preparar({ post });
    await completar(p);
    await ciclo();
    const resultados = p.flujo.obtenerFlujoResultados();
    assert.equal(resultados.obtenerEstado().fase, 'error');
    assert.equal(resultados.obtenerEstado().finalizacionIniciada, true);
    assert.equal(resultados.obtenerEstado().resultado, null);
    p.tiempo(310_000);
    p.flujo.verificarTiempo();
    p.flujo.siguiente();
    assert.equal(p.flujo.obtenerFlujoResultados(), resultados);
    await resultados.finalizar();
    await ciclo();
    assert.equal(post.mock.callCount(), 1);
  });
}

test('finalización automática: una respuesta de cierre inválida no fabrica resultados ni permite otro POST', async () => {
  const post = mock.fn(async () => ({ data: { status: 'success', data: { intentoId: 999 } } }));
  const p = preparar({ post });
  await completar(p);
  await ciclo();
  const resultados = p.flujo.obtenerFlujoResultados();
  assert.equal(resultados.obtenerEstado().fase, 'error');
  assert.equal(resultados.obtenerEstado().resultado, null);
  await resultados.finalizar();
  assert.equal(post.mock.callCount(), 1);
});

test('BUG-01: cinco confirmadas que vencen antes de Ver resultados conservan recuperación explícita', async () => {
  const p = preparar();
  for (let i = 0; i < 5; i++) {
    await confirmar(p, i);
    if (i < 4) p.flujo.siguiente();
  }
  p.tiempo(300_000);
  p.flujo.siguiente();
  assert.equal(p.flujo.obtenerEstado().fase, 'vencido');
  assert.equal(p.flujo.obtenerFlujoResultados(), null);
  p.flujo.abrirRecuperacion();
  const resultados = p.flujo.obtenerFlujoResultados();
  assert.equal(resultados.obtenerEstado().fase, 'listo');
  assert.equal(resultados.obtenerEstado().vencido, true);
  await ciclo();
  assert.equal(p.post.mock.callCount(), 0);
});

test('BUG-02: quinta respuesta incierta no inicia finalización automática', async () => {
  const intento = crearIntentoMock();
  const p = preparar({
    responder: async (_id, cuerpo) => {
      const indice = intento.data.preguntas.findIndex((p) => p.id === cuerpo.preguntaId);
      if (indice === 4) throw new Error('confirmación perdida');
      return crearConfirmacionMock(intento, indice);
    },
  });
  for (let i = 0; i < 5; i++) {
    await confirmar(p, i);
    p.flujo.siguiente();
  }
  assert.equal(p.flujo.obtenerEstado().fase, 'incierto');
  assert.equal(p.flujo.obtenerEstado().confirmadas, 4);
  assert.equal(p.flujo.obtenerFlujoResultados(), null);
  await ciclo();
  assert.equal(p.post.mock.callCount(), 0);
});
