import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearConsultaCursos } from '../services/cursosDocenteService.js';
import { errorPanelDocente } from '../services/errorPanelDocente.js';

test('Q-20: contrato Swagger, GET, cero estudiantes y cancelación', async () => {
  const data = [
    { id: 1, nombre: 'Curso de prueba', colegio: { nombre: 'Colegio' }, totalEstudiantes: 0 },
  ];
  const get = mock.fn(async () => ({ data: { status: 'success', data } }));
  const { signal } = new AbortController();
  assert.equal(await crearConsultaCursos({ get })({ signal }), data);
  assert.deepEqual(get.mock.calls[0].arguments, ['/docente/cursos', { signal }]);
  assert.deepEqual(
    await crearConsultaCursos({ get: async () => ({ data: { status: 'success', data: [] } }) })(),
    [],
  );
});

test('Q-20: no confunde contratos inválidos con lista vacía', async () => {
  for (const data of [
    null,
    [],
    { data: [] },
    { status: 'success', data: {} },
    { status: 'success', data: [{ id: 0 }] },
    { status: 'success', data: [{ id: 1 }, { id: '1' }] },
  ]) {
    await assert.rejects(crearConsultaCursos({ get: async () => ({ data }) })(), /formato/);
  }
});

for (const fallo of [
  { response: { status: 401 } },
  { response: { status: 403 } },
  { response: { status: 500 } },
  { code: 'ERR_NETWORK' },
  { code: 'ECONNABORTED' },
]) {
  test(`Q-20: conserva error ${fallo.response?.status || fallo.code}`, async () => {
    await assert.rejects(
      crearConsultaCursos({
        get: async () => {
          throw fallo;
        },
      })(),
      (error) => error === fallo,
    );
    const detalle = errorPanelDocente(fallo);
    assert.equal(detalle.reintentar, ![401, 403].includes(fallo.response?.status));
    assert.equal(typeof detalle.mensaje, 'string');
  });
}
