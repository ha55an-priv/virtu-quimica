import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CODIGO_CONTRATO_PROGRESO_GLOBAL } from '../services/progresoEstudiante.js';
import { crearServicioProgresoEstudiante } from '../services/progresoEstudianteService.js';

const respuestaReal = {
  status: 'success',
  data: {
    totalLecciones: 6,
    totalEstudiadas: 2,
    porcentajeGlobal: 33.3,
    leccionesEstudiadasIds: [1, 2],
  },
};

test('consulta GET /estudiantes/progreso y valida la respuesta', async () => {
  const llamadas = [];
  const control = new AbortController();
  const cliente = {
    async get(...args) {
      llamadas.push(args);
      return { data: respuestaReal };
    },
  };
  const servicio = crearServicioProgresoEstudiante(cliente);
  const progreso = await servicio.consultarProgresoGlobal({ signal: control.signal });

  assert.deepEqual(llamadas, [['/estudiantes/progreso', { signal: control.signal }]]);
  assert.equal(progreso.porcentajeGlobal, 33.3);
  assert.equal(progreso.totalEstudiadas, 2);
});

test('rechaza respuestas inválidas en lugar de mostrar cifras inventadas', async () => {
  const servicio = crearServicioProgresoEstudiante({
    get: async () => ({
      data: {
        status: 'success',
        data: {
          totalLecciones: 6,
          totalEstudiadas: 2,
          porcentajeGlobal: 150,
          leccionesEstudiadasIds: [1, 2],
        },
      },
    }),
  });

  await assert.rejects(
    servicio.consultarProgresoGlobal(),
    (error) => error.code === CODIGO_CONTRATO_PROGRESO_GLOBAL,
  );
});

test('propaga el error original del transporte', async () => {
  const fallo = Object.assign(new Error('sin red'), { code: 'ERR_NETWORK' });
  const servicio = crearServicioProgresoEstudiante({
    get: async () => {
      throw fallo;
    },
  });

  await assert.rejects(servicio.consultarProgresoGlobal(), (error) => error === fallo);
});
