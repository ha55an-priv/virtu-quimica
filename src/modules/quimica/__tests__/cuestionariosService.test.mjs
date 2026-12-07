import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados.js';
import { crearServicioCuestionarios, INICIO_NO_ENVIADO } from '../services/cuestionariosService.js';
import { crearServicioResultados } from '../services/resultadosCuestionarioService.js';
import { crearConfirmacionMock, crearIntentoMock } from './fixtures/cuestionarioSecuencial.mjs';

test('inicio, respuestas, cierre y progreso conservan la identidad y los datos del servidor', async () => {
  const inicio = crearIntentoMock();
  let posicion = 0;
  const post = mock.fn(async (ruta) => {
    if (ruta.endsWith('/iniciar')) return { data: inicio };
    if (ruta.endsWith('/responder')) return { data: crearConfirmacionMock(inicio, posicion++) };
    return {
      data: {
        status: 'success',
        data: { intentoId: 91, aciertos: 4, totalPreguntas: 5, calificacion: 6.2, aprobado: true },
      },
    };
  });
  const get = mock.fn(async () => ({
    data: { status: 'success', data: { id: 27, estadoEstudiante: 'ESTUDIADO' } },
  }));
  const cliente = { post, get };
  const { iniciarCuestionario, responder } = crearServicioCuestionarios(cliente);
  const { finalizarIntento, consultarEstadoLeccion } = crearServicioResultados(cliente);
  const intento = await iniciarCuestionario('16', { leccionId: 27 });
  assert.equal(intento.data.intentoId, 91);
  const flujo = crearCuestionarioConResultados({
    intento,
    responder,
    finalizar: finalizarIntento,
    consultarLeccion: consultarEstadoLeccion,
  });
  for (const pregunta of intento.data.preguntas) {
    flujo.seleccionar(pregunta.opciones[0].id);
    const envio = flujo.enviar();
    assert.equal(flujo.enviar(), envio);
    const confirmado = await envio;
    assert.equal(confirmado.confirmacion.esCorrecta, false);
    assert.equal(confirmado.confirmacion.explicacion, 'Explicación simulada del servidor');
    flujo.siguiente();
  }
  const resultados = flujo.obtenerFlujoResultados();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resultados.obtenerEstado().fase, 'resultado');
  assert.equal(
    post.mock.calls.filter(({ arguments: [ruta] }) => ruta === '/intentos/91/finalizar').length,
    1,
  );
  const cierre = resultados.finalizar();
  assert.equal(resultados.finalizar(), cierre);
  const { resultado } = await cierre;
  assert.equal(resultado.calificacion, 6.2);
  assert.equal(resultado.aciertos, 4);
  assert.equal(resultado.aprobado, true);
  const alVolver = mock.fn();
  await resultados.volverALeccion(alVolver);
  assert.equal(alVolver.mock.calls[0].arguments[0].estadoEstudiante, 'ESTUDIADO');
  assert.equal(get.mock.calls[0].arguments[0], '/lecciones/27');
  assert.deepEqual(
    post.mock.calls.map(({ arguments: args }) => args),
    [
      ['/cuestionarios/16/iniciar'],
      ...intento.data.preguntas.map((pregunta) => [
        '/intentos/91/responder',
        { preguntaId: pregunta.id, opcionSeleccionadaId: pregunta.opciones[0].id },
      ]),
      ['/intentos/91/finalizar'],
    ],
  );
});

test('identificadores y cuerpos inválidos se rechazan antes de cualquier POST', async () => {
  const post = mock.fn();
  const servicio = crearServicioCuestionarios({ post });
  for (const id of [0, true, undefined, '', '1/2', 3.5, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(servicio.iniciarCuestionario(id), TypeError);
    await assert.rejects(
      servicio.responder(id, { preguntaId: 1, opcionSeleccionadaId: 2 }),
      TypeError,
    );
  }
  await assert.rejects(servicio.iniciarCuestionario(1, { leccionId: 0 }), TypeError);
  await assert.rejects(servicio.responder(2), TypeError);
  await assert.rejects(
    servicio.responder(2, { preguntaId: 1, opcionSeleccionadaId: {} }),
    TypeError,
  );
  assert.equal(post.mock.callCount(), 0);
});

test('rechaza intentos incompatibles y confirmaciones inesperadas', async () => {
  const intento = crearIntentoMock();
  const servicio = (data) =>
    crearServicioCuestionarios({ get: async () => ({}), post: async () => ({ data }) });
  await assert.rejects(servicio(intento).iniciarCuestionario(4, { leccionId: 8 }), /otra lección/);
  intento.data.intentoId = null;
  await assert.rejects(servicio(intento).iniciarCuestionario(4), /intento y una lección válidos/);
  await assert.rejects(
    servicio({ status: 'success', data: { preguntaId: 2 } }).responder(3, {
      preguntaId: 1,
      opcionSeleccionadaId: 5,
    }),
    /confirmación para la pregunta enviada/,
  );
});

test('conserva los errores HTTP y de conexión sin repetir escrituras', async () => {
  for (const fallo of [
    { response: { status: 400 } },
    { response: { status: 401 } },
    { code: 'ERR_NETWORK' },
  ]) {
    const post = mock.fn(async () => {
      throw fallo;
    });
    const servicio = crearServicioCuestionarios({ post });
    await assert.rejects(servicio.iniciarCuestionario(1), (error) => error === fallo);
    await assert.rejects(
      servicio.responder(1, { preguntaId: 2, opcionSeleccionadaId: 3 }),
      (error) => error === fallo,
    );
    assert.equal(post.mock.callCount(), 2);
  }
});

test('distingue fallo previo al POST de pérdida de conexión después de intentarlo', async () => {
  const fallo = Object.assign(new Error('red'), { code: 'ERR_NETWORK' });
  const antesDeEnviar = mock.fn();
  const get = mock.fn(async () => {
    throw fallo;
  });
  const post = mock.fn(async () => {
    throw fallo;
  });
  const { iniciarCuestionario } = crearServicioCuestionarios({ get, post });

  await assert.rejects(
    iniciarCuestionario(4, { leccionId: 27, antesDeEnviar }),
    (error) => error.code === INICIO_NO_ENVIADO && error.cause === fallo,
  );
  assert.equal(post.mock.callCount(), 0);
  assert.equal(antesDeEnviar.mock.callCount(), 0);

  get.mock.mockImplementation(async () => ({}));
  await assert.rejects(
    iniciarCuestionario(4, { leccionId: 27, antesDeEnviar }),
    (error) => error === fallo,
  );
  assert.equal(post.mock.callCount(), 1);
  assert.equal(antesDeEnviar.mock.callCount(), 1);
});
