import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearFlujoResultadosCuestionario } from '../services/flujoResultadosCuestionario.js';
import {
  presentarResultadoCuestionario,
  validarResultadoCuestionario,
} from '../services/resultadoCuestionario.js';
import {
  crearServicioResultados,
  mensajeErrorResultados,
} from '../services/resultadosCuestionarioService.js';

// MOCKS aislados: no son resultados obtenidos de una evaluación real ni una escala oficial.
function resultadoMock(cambios = {}) {
  return {
    intentoId: 3,
    aciertos: 5,
    totalPreguntas: 5,
    calificacion: 7,
    aprobado: true,
    leccionCompletada: true,
    unidadCompletada: false,
    retroalimentacion: [
      {
        preguntaId: 12,
        enunciado: 'Pregunta aislada de prueba',
        opcionCorrectaTexto: 'Opción correcta de prueba',
        opcionSeleccionadaTexto: 'Opción seleccionada de prueba',
        acerto: true,
        solucion: 'Explicación de prueba',
      },
    ],
    ...cambios,
  };
}

function respuestaMock(data) {
  return { data: { status: 'success', data } };
}

function pendiente() {
  let resolver;
  const promesa = new Promise((resolve) => {
    resolver = resolve;
  });
  return { promesa, resolver };
}

function flujoMock(cambios = {}) {
  return crearFlujoResultadosCuestionario({
    intentoId: 3,
    leccionId: 4,
    finalizar: async () => resultadoMock(),
    consultarLeccion: async () => ({ id: 4, estadoEstudiante: 'ESTUDIADO' }),
    ...cambios,
  });
}

test('finalización exitosa: POST al intento real sin cuerpo de nota ni respuestas', async () => {
  const oficial = resultadoMock();
  const post = mock.fn(async () => respuestaMock(oficial));
  const servicio = crearServicioResultados({ post });
  const resultado = await servicio.finalizarIntento(3);
  assert.deepEqual(post.mock.calls[0].arguments, ['/intentos/3/finalizar']);
  assert.deepEqual(resultado, oficial);
  assert.equal(post.mock.callCount(), 1);
});

test('el transporte acepta un id numérico de ruta sin alterar su identidad', async () => {
  const post = mock.fn(async () => respuestaMock(resultadoMock()));
  await crearServicioResultados({ post }).finalizarIntento('3');
  assert.deepEqual(post.mock.calls[0].arguments, ['/intentos/3/finalizar']);
});

test('identificadores inválidos se rechazan antes de cualquier petición', async () => {
  const post = mock.fn();
  const servicio = crearServicioResultados({ post });
  for (const id of [null, undefined, 0, -1, true, {}, '3/otro', '3.0', ' 3 ', NaN]) {
    await assert.rejects(servicio.finalizarIntento(id), TypeError);
  }
  assert.equal(post.mock.callCount(), 0);
});

test('rechaza envelopes de éxito inválidos y resultados de otro intento', async () => {
  for (const payload of [
    null,
    {},
    { status: 'error', data: resultadoMock() },
    { status: 'success', data: null },
    { status: 'success', data: [] },
    { status: 'success', data: resultadoMock({ intentoId: 8 }) },
  ]) {
    const servicio = crearServicioResultados({ post: async () => ({ data: payload }) });
    await assert.rejects(servicio.finalizarIntento(3), { code: 'Q17_CONTRATO_INVALIDO' });
  }
});

test('errores HTTP conservan el error Axios original para el mecanismo central', async () => {
  for (const status of [400, 401, 403, 404, 409, 500]) {
    const error = Object.assign(new Error('Mock HTTP'), { response: { status } });
    const servicio = crearServicioResultados({
      post: async () => {
        throw error;
      },
    });
    await assert.rejects(servicio.finalizarIntento(3), (recibido) => recibido === error);
    assert.ok(mensajeErrorResultados(error).length > 0);
  }
});

test('error de conexión y timeout no se convierten en un resultado ni en cero puntos', async () => {
  for (const code of ['ERR_NETWORK', 'ECONNABORTED']) {
    const error = Object.assign(new Error('Mock conexión'), { code });
    const servicio = crearServicioResultados({
      post: async () => {
        throw error;
      },
    });
    await assert.rejects(servicio.finalizarIntento(3), (recibido) => recibido === error);
    assert.match(mensajeErrorResultados(error), /conexión/);
  }
});

test('consulta el estado original de la lección y transmite AbortSignal', async () => {
  const signal = new AbortController().signal;
  const get = mock.fn(async () => respuestaMock({ id: 4, estadoEstudiante: 'PENDIENTE' }));
  const servicio = crearServicioResultados({ get });
  assert.deepEqual(await servicio.consultarEstadoLeccion(4, { signal }), {
    id: 4,
    estadoEstudiante: 'PENDIENTE',
  });
  assert.deepEqual(get.mock.calls[0].arguments, ['/lecciones/4', { signal }]);
});

test('consulta de progreso rechaza ids y estados incoherentes del servidor', async () => {
  for (const data of [
    { id: 9, estadoEstudiante: 'ESTUDIADO' },
    { id: 4, estadoEstudiante: 'APROBADO' },
    { id: 4 },
  ]) {
    const servicio = crearServicioResultados({ get: async () => respuestaMock(data) });
    await assert.rejects(servicio.consultarEstadoLeccion(4), { code: 'Q17_CONTRATO_INVALIDO' });
  }
});

for (const aciertos of [0, 1, 2, 3, 4, 5]) {
  test(`${aciertos}/5: muestra ${aciertos >= 4 ? 'aprobado' : 'reprobado'} según el campo oficial`, () => {
    const oficial = resultadoMock({ aciertos, aprobado: aciertos >= 4, calificacion: 4.6 });
    const vista = presentarResultadoCuestionario(oficial);
    assert.equal(vista.estadoTexto, aciertos >= 4 ? 'Aprobado' : 'Reprobado');
    assert.equal(vista.aprobado, oficial.aprobado);
    assert.equal(vista.aciertosTexto, `${aciertos}/5`);
    assert.equal(vista.puntajeTexto, '4.6');
    assert.equal(vista.advertencia, null);
  });
}

test('no inventa una escala máxima ni redondea la calificación oficial', () => {
  const vista = presentarResultadoCuestionario(resultadoMock({ calificacion: 12.3456 }));
  assert.equal(vista.puntajeTexto, '12.3456');
  assert.equal(vista.aciertosTexto, '5/5');
});

test('aprobación contradictoria se conserva con advertencia en vez de recalcularse', () => {
  for (const [aciertos, aprobado] of [
    [3, true],
    [4, false],
  ]) {
    const vista = presentarResultadoCuestionario(resultadoMock({ aciertos, aprobado }));
    assert.equal(vista.aprobado, aprobado);
    assert.match(vista.advertencia, /4\/5/);
  }
});

test('otra cantidad de preguntas se presenta sin aplicar un umbral local', () => {
  const vista = presentarResultadoCuestionario(
    resultadoMock({ totalPreguntas: 8, aprobado: false }),
  );
  assert.equal(vista.aciertosTexto, '5/8');
  assert.equal(vista.estadoTexto, 'Reprobado');
  assert.ok(vista.advertencia);
});

test('respuesta inválida del backend: no coacciona ni fabrica propiedades obligatorias', () => {
  const invalidos = [
    null,
    {},
    resultadoMock({ intentoId: 0 }),
    resultadoMock({ aciertos: '4' }),
    resultadoMock({ aciertos: -1 }),
    resultadoMock({ aciertos: 6 }),
    resultadoMock({ totalPreguntas: 0 }),
    resultadoMock({ calificacion: '7' }),
    resultadoMock({ calificacion: NaN }),
    resultadoMock({ calificacion: Infinity }),
    resultadoMock({ aprobado: 'true' }),
    resultadoMock({ leccionCompletada: 'true' }),
  ];
  for (const datos of invalidos) {
    assert.throws(() => validarResultadoCuestionario(datos), { code: 'Q17_CONTRATO_INVALIDO' });
  }
});

test('feedback ausente o parcial no se usa para recalcular los aciertos', () => {
  assert.equal(presentarResultadoCuestionario(resultadoMock()).retroalimentacion.length, 1);
  const vista = presentarResultadoCuestionario(resultadoMock({ retroalimentacion: undefined }));
  assert.deepEqual(vista.retroalimentacion, []);
  assert.equal(vista.aciertos, 5);
});

test('rechaza feedback inválido o preguntas duplicadas sin ocultar el error', () => {
  const respuesta = resultadoMock().retroalimentacion[0];
  for (const detalle of [
    {},
    [null],
    [{ ...respuesta, acerto: 'true' }],
    [{ ...respuesta, opcionCorrectaTexto: '' }],
    [{ ...respuesta, solucion: 2 }],
    [respuesta, respuesta],
  ]) {
    assert.throws(
      () => presentarResultadoCuestionario(resultadoMock({ retroalimentacion: detalle })),
      { code: 'Q17_CONTRATO_INVALIDO' },
    );
  }
});

test('la presentación conserva datos oficiales y no modifica la respuesta original', () => {
  const oficial = resultadoMock();
  const antes = structuredClone(oficial);
  const vista = presentarResultadoCuestionario(oficial);
  for (const campo of [
    'intentoId',
    'aciertos',
    'totalPreguntas',
    'calificacion',
    'aprobado',
    'leccionCompletada',
    'unidadCompletada',
  ]) {
    assert.equal(vista[campo], oficial[campo]);
  }
  assert.deepEqual(vista.retroalimentacion, oficial.retroalimentacion);
  assert.deepEqual(oficial, antes);
  assert.notEqual(vista.retroalimentacion[0], oficial.retroalimentacion[0]);
});

test('crear el flujo no inicia ni finaliza un intento y no inventa resultados', () => {
  const finalizar = mock.fn();
  const flujo = flujoMock({ finalizar });
  assert.equal(flujo.obtenerEstado().fase, 'listo');
  assert.equal(flujo.obtenerEstado().resultado, null);
  assert.equal(finalizar.mock.callCount(), 0);
  assert.throws(() => flujoMock({ intentoId: undefined }), TypeError);
});

test('doble finalización simultánea y posterior usa una sola petición', async () => {
  const diferida = pendiente();
  const finalizar = mock.fn(() => diferida.promesa);
  const flujo = flujoMock({ finalizar });
  const primera = flujo.finalizar();
  assert.equal(flujo.obtenerEstado().fase, 'finalizando');
  assert.equal(flujo.finalizar(), primera);
  await Promise.resolve();
  assert.equal(finalizar.mock.callCount(), 1);
  diferida.resolver(resultadoMock());
  await primera;
  await flujo.finalizar();
  assert.equal(finalizar.mock.callCount(), 1);
  assert.equal(flujo.obtenerEstado().fase, 'resultado');
});

test('un intento con resultado inicial no vuelve a finalizarse', async () => {
  const finalizar = mock.fn();
  const flujo = flujoMock({ finalizar, resultadoInicial: resultadoMock() });
  await flujo.finalizar();
  assert.equal(finalizar.mock.callCount(), 0);
  assert.equal(flujo.obtenerEstado().resultado.aciertos, 5);
});

test('intento conocido como finalizado sin resultados muestra ausencia de datos sin POST', async () => {
  const finalizar = mock.fn();
  const flujo = flujoMock({ finalizar, intentoYaFinalizado: true });
  await flujo.finalizar();
  assert.equal(finalizar.mock.callCount(), 0);
  assert.equal(flujo.obtenerEstado().fase, 'sin-resultados');
  assert.equal(flujo.obtenerEstado().resultado, null);
});

test('un resultado inicial inválido no habilita otra finalización', async () => {
  const finalizar = mock.fn();
  const flujo = flujoMock({ finalizar, resultadoInicial: resultadoMock({ intentoId: 99 }) });
  await flujo.finalizar();
  assert.equal(finalizar.mock.callCount(), 0);
  assert.equal(flujo.obtenerEstado().fase, 'error');
});

test('respuesta inválida después del POST bloquea repetición y no presenta un resultado ficticio', async () => {
  const finalizar = mock.fn(async () => resultadoMock({ calificacion: undefined }));
  const flujo = flujoMock({ finalizar });
  await flujo.finalizar();
  await flujo.finalizar();
  assert.equal(finalizar.mock.callCount(), 1);
  assert.equal(flujo.obtenerEstado().resultado, null);
  assert.equal(flujo.obtenerEstado().fase, 'error');
});

test('error de red o HTTP 409 no provoca un segundo POST ni se interpreta como aprobación', async () => {
  for (const error of [
    Object.assign(new Error('Mock red'), { code: 'ERR_NETWORK' }),
    Object.assign(new Error('Mock 409'), { response: { status: 409 } }),
  ]) {
    const finalizar = mock.fn(async () => {
      throw error;
    });
    const flujo = flujoMock({ finalizar });
    await flujo.finalizar();
    await flujo.finalizar();
    assert.equal(finalizar.mock.callCount(), 1);
    assert.equal(flujo.obtenerEstado().resultado, null);
    assert.ok(flujo.obtenerEstado().error);
  }
});

test('al regresar consulta progreso fresco antes de invocar el callback del detalle', async () => {
  const orden = [];
  const fresco = { id: 4, estadoEstudiante: 'ESTUDIADO', titulo: 'Lección mock' };
  const flujo = flujoMock({
    finalizar: async () => {
      orden.push('POST');
      return resultadoMock();
    },
    consultarLeccion: async (id) => {
      assert.equal(id, 4);
      orden.push('GET');
      return fresco;
    },
  });
  await flujo.finalizar();
  await flujo.volverALeccion((leccion) => {
    orden.push('volver');
    assert.equal(leccion, fresco);
  });
  assert.deepEqual(orden, ['POST', 'GET', 'volver']);
  assert.equal(flujo.obtenerEstado().leccionActualizada, fresco);
  assert.equal(flujo.obtenerEstado().fase, 'regresado');
});

test('no convierte aprobación en progreso local: conserva PENDIENTE si lo devuelve el GET', async () => {
  const flujo = flujoMock({
    resultadoInicial: resultadoMock(),
    consultarLeccion: async () => ({ id: 4, estadoEstudiante: 'PENDIENTE' }),
  });
  await flujo.volverALeccion((leccion) => assert.equal(leccion.estadoEstudiante, 'PENDIENTE'));
  assert.equal(flujo.obtenerEstado().leccionActualizada.estadoEstudiante, 'PENDIENTE');
});

test('no regresa antes de terminar ni con una finalización pendiente', async () => {
  const diferida = pendiente();
  const consultarLeccion = mock.fn();
  const onVolver = mock.fn();
  const flujo = flujoMock({ finalizar: () => diferida.promesa, consultarLeccion });
  await flujo.volverALeccion(onVolver);
  const finalizacion = flujo.finalizar();
  await flujo.volverALeccion(onVolver);
  assert.equal(consultarLeccion.mock.callCount(), 0);
  assert.equal(onVolver.mock.callCount(), 0);
  diferida.resolver(resultadoMock());
  await finalizacion;
});

test('fallo al refrescar no navega con progreso obsoleto; solo reintenta el GET', async () => {
  let lecturas = 0;
  const finalizar = mock.fn(async () => resultadoMock());
  const onVolver = mock.fn();
  const flujo = flujoMock({
    finalizar,
    consultarLeccion: async () => {
      if (++lecturas === 1) throw new Error('Mock red');
      return { id: 4, estadoEstudiante: 'ESTUDIADO' };
    },
  });
  await flujo.finalizar();
  await flujo.volverALeccion(onVolver);
  assert.equal(onVolver.mock.callCount(), 0);
  assert.equal(flujo.obtenerEstado().leccionActualizada, null);
  assert.ok(flujo.obtenerEstado().errorRegreso);
  assert.equal(flujo.obtenerEstado().resultado.aciertos, 5);
  await flujo.volverALeccion(onVolver);
  assert.equal(lecturas, 2);
  assert.equal(onVolver.mock.callCount(), 1);
  assert.equal(finalizar.mock.callCount(), 1);
});

test('un GET de otra lección no actualiza el detalle', async () => {
  const onVolver = mock.fn();
  const flujo = flujoMock({
    resultadoInicial: resultadoMock(),
    consultarLeccion: async () => ({ id: 99, estadoEstudiante: 'ESTUDIADO' }),
  });
  await flujo.volverALeccion(onVolver);
  assert.equal(onVolver.mock.callCount(), 0);
  assert.ok(flujo.obtenerEstado().errorRegreso);
});

test('doble regreso comparte consulta y ejecuta el callback una sola vez', async () => {
  const diferida = pendiente();
  const consultarLeccion = mock.fn(() => diferida.promesa);
  const onVolver = mock.fn();
  const flujo = flujoMock({ resultadoInicial: resultadoMock(), consultarLeccion });
  const primera = flujo.volverALeccion(onVolver);
  assert.equal(flujo.volverALeccion(onVolver), primera);
  assert.equal(flujo.obtenerEstado().fase, 'actualizando-leccion');
  diferida.resolver({ id: 4, estadoEstudiante: 'ESTUDIADO' });
  await primera;
  await flujo.volverALeccion(onVolver);
  assert.equal(consultarLeccion.mock.callCount(), 1);
  assert.equal(onVolver.mock.callCount(), 1);
});

test('snapshots estables y suscripción cancelable notifican la interfaz sin duplicar peticiones', async () => {
  const flujo = flujoMock();
  assert.equal(flujo.obtenerEstado(), flujo.obtenerEstado());
  const notificar = mock.fn();
  const cancelar = flujo.suscribir(notificar);
  await flujo.finalizar();
  assert.equal(notificar.mock.callCount(), 2);
  cancelar();
  await flujo.volverALeccion(() => {});
  assert.equal(notificar.mock.callCount(), 2);
});
