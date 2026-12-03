import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CODIGO_CONTRATO_PROGRESO_GLOBAL,
  errorContratoProgresoGlobal,
  formatearPorcentajeGlobal,
  mapearProgresoGlobal,
  mensajeErrorProgresoGlobal,
  textoProgresoGlobal,
} from '../services/progresoEstudiante.js';

// Copia literal saneada de GET /estudiantes/progreso (2026-12-03).
const respuestaReal = {
  status: 'success',
  data: {
    totalLecciones: 9,
    totalEstudiadas: 9,
    porcentajeGlobal: 100,
    leccionesEstudiadasIds: [6, 1, 5, 2, 60001, 60002, 60003, 3, 4],
  },
};

test('conserva el resumen oficial sin recalcular el porcentaje', () => {
  const progreso = mapearProgresoGlobal(respuestaReal);
  assert.equal(progreso.totalLecciones, 9);
  assert.equal(progreso.totalEstudiadas, 9);
  assert.equal(progreso.porcentajeGlobal, 100);
  assert.deepEqual(progreso.leccionesEstudiadasIds, [6, 1, 5, 2, 60001, 60002, 60003, 3, 4]);
  assert.ok(Object.isFrozen(progreso));
  assert.ok(Object.isFrozen(progreso.leccionesEstudiadasIds));
});

test('no deriva el porcentaje a partir de los totales', () => {
  const progreso = mapearProgresoGlobal({
    status: 'success',
    data: {
      totalLecciones: 9,
      totalEstudiadas: 8,
      porcentajeGlobal: 88.9,
      leccionesEstudiadasIds: [1, 2, 3],
    },
  });
  assert.equal(progreso.porcentajeGlobal, 88.9);
});

test('rechaza formas que no cumplen el contrato publicado', () => {
  const base = respuestaReal.data;
  for (const payload of [
    null,
    { status: 'error', data: base },
    { status: 'success', data: null },
    { status: 'success', data: [] },
    { status: 'success', data: { ...base, totalLecciones: -1 } },
    { status: 'success', data: { ...base, totalEstudiadas: 10 } },
    { status: 'success', data: { ...base, totalEstudiadas: 1.5 } },
    { status: 'success', data: { ...base, porcentajeGlobal: 101 } },
    { status: 'success', data: { ...base, porcentajeGlobal: -0.1 } },
    { status: 'success', data: { ...base, porcentajeGlobal: '100' } },
    { status: 'success', data: { ...base, leccionesEstudiadasIds: '1,2' } },
    { status: 'success', data: { ...base, leccionesEstudiadasIds: [1, 1] } },
    { status: 'success', data: { ...base, leccionesEstudiadasIds: [0] } },
  ]) {
    assert.throws(
      () => mapearProgresoGlobal(payload),
      (error) => error.code === CODIGO_CONTRATO_PROGRESO_GLOBAL,
    );
  }
});

test('formatea el porcentaje sin inventar decimales', () => {
  assert.equal(formatearPorcentajeGlobal(100), '100');
  assert.equal(formatearPorcentajeGlobal(33.3), '33.3');
  assert.equal(formatearPorcentajeGlobal(0), '0');
  assert.equal(formatearPorcentajeGlobal(Number.NaN), null);
  assert.equal(formatearPorcentajeGlobal('50'), null);
});

test('describe los totales incluyendo el singular', () => {
  assert.equal(
    textoProgresoGlobal({ totalLecciones: 6, totalEstudiadas: 2 }),
    '2 de 6 lecciones estudiadas',
  );
  assert.equal(
    textoProgresoGlobal({ totalLecciones: 1, totalEstudiadas: 0 }),
    '0 de 1 lección estudiadas',
  );
  assert.equal(textoProgresoGlobal(null), null);
});

test('traduce errores de sesión, permisos y red', () => {
  assert.match(mensajeErrorProgresoGlobal({ response: { status: 401 } }), /sesión/i);
  assert.match(mensajeErrorProgresoGlobal({ response: { status: 403 } }), /estudiantes/i);
  assert.match(mensajeErrorProgresoGlobal({ code: 'ERR_NETWORK' }), /conectar/i);
  assert.match(mensajeErrorProgresoGlobal({ code: 'ECONNABORTED' }), /tardó/i);
  assert.match(mensajeErrorProgresoGlobal(errorContratoProgresoGlobal()), /no reconocido/i);
});
