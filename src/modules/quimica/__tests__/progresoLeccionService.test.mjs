import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CODIGO_CONTRATO_PROGRESO } from '../services/progresoLeccion.js';
import {
  crearServicioProgreso,
  mapearRespuestaMarcado,
} from '../services/progresoLeccionService.js';

// Copia literal saneada de POST /lecciones/4/marcar-estudiado (2026-12-02).
const respuestaReal = {
  status: 'success',
  message: 'Lección marcada como estudiada exitosamente',
  data: {
    leccionId: 4,
    titulo: 'Enlaces Covalentes e Iónicos',
    estado: 'ESTUDIADO',
    fechaCompletado: '2026-12-03T01:15:37.544Z',
    unidadId: 4,
    unidadCompletada: true,
  },
};

test('mapea la respuesta real y conserva el estado confirmado por el servidor', () => {
  const actualizacion = mapearRespuestaMarcado(respuestaReal, '4');
  assert.equal(actualizacion.leccionId, 4);
  assert.equal(actualizacion.estado, 'ESTUDIADO');
  assert.equal(actualizacion.unidadCompletada, true);
  assert.equal(actualizacion.fechaCompletado, '2026-12-03T01:15:37.544Z');
  assert.ok(Object.isFrozen(actualizacion));
});

test('rechaza identificadores distintos, estados no aprobados y formas inválidas', () => {
  for (const [payload, id] of [
    [respuestaReal, '5'],
    [{ ...respuestaReal, data: { ...respuestaReal.data, estado: 'PENDIENTE' } }, '4'],
    [{ ...respuestaReal, data: { ...respuestaReal.data, leccionId: 5 } }, '4'],
    [{ status: 'error', data: respuestaReal.data }, '4'],
    [{ status: 'success', data: null }, '4'],
    [null, '4'],
  ]) {
    assert.throws(
      () => mapearRespuestaMarcado(payload, id),
      (error) => error.code === CODIGO_CONTRATO_PROGRESO,
    );
  }
});

test('el servicio hace POST sin cuerpo y valida el id contra la respuesta', async () => {
  const llamadas = [];
  const cliente = {
    async post(...args) {
      llamadas.push(args);
      return { data: respuestaReal };
    },
  };
  const servicio = crearServicioProgreso(cliente);
  const actualizacion = await servicio.marcarLeccionEstudiada(4);

  assert.deepEqual(llamadas, [['/lecciones/4/marcar-estudiado']]);
  assert.equal(actualizacion.leccionId, 4);
  assert.equal(actualizacion.estado, 'ESTUDIADO');
});

test('el servicio rechaza ids inválidos antes de llamar al transporte', async () => {
  let llamadas = 0;
  const servicio = crearServicioProgreso({
    post: async () => {
      llamadas++;
      return { data: respuestaReal };
    },
  });

  for (const id of [0, -1, '4.5', null, undefined]) {
    await assert.rejects(servicio.marcarLeccionEstudiada(id), TypeError);
  }
  assert.equal(llamadas, 0);
});
