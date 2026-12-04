import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { crearConsultaEstudiantes } from '../services/estudiantesCursoService.js';

const datos = (estudiantes = []) => ({
  curso: { id: 4, nombre: 'Curso de prueba' },
  totalEstudiantes: estudiantes.length,
  estudiantes,
});

test('Q-21: GET del curso seleccionado y contrato data.estudiantes', async () => {
  const data = datos([
    { estudianteId: 9, nombreCompleto: 'Estudiante de prueba', username: 'prueba' },
  ]);
  const get = mock.fn(async () => ({ data: { status: 'success', data } }));
  const { signal } = new AbortController();
  assert.equal(await crearConsultaEstudiantes({ get })('4', { signal }), data);
  assert.deepEqual(get.mock.calls[0].arguments, ['/docente/cursos/4/estudiantes', { signal }]);
});

test('Q-21: lista vacía válida, sin inventar estudiantes', async () => {
  const data = datos();
  assert.equal(
    await crearConsultaEstudiantes({ get: async () => ({ data: { status: 'success', data } }) })(4),
    data,
  );
});

test('Q-21: parámetros inválidos no llegan al transporte', async () => {
  const get = mock.fn();
  for (const id of [
    undefined,
    null,
    true,
    {},
    [],
    0,
    -1,
    1.5,
    '',
    ' 4 ',
    '04',
    '4/estudiantes',
    'abc',
    '9007199254740992',
  ]) {
    await assert.rejects(crearConsultaEstudiantes({ get })(id), TypeError);
  }
  assert.equal(get.mock.callCount(), 0);
});

test('Q-21: rechaza curso diferente, IDs inválidos/duplicados y formatos no documentados', async () => {
  for (const data of [
    null,
    [],
    { estudiantes: [] },
    { ...datos(), curso: { id: 5 } },
    { ...datos(), estudiantes: null },
    datos([{ estudianteId: 0 }]),
    datos([{ id: 9 }]),
    datos([{ estudianteId: 9 }, { estudianteId: '9' }]),
  ]) {
    await assert.rejects(
      crearConsultaEstudiantes({ get: async () => ({ data: { status: 'success', data } }) })(4),
      /formato o curso/,
    );
  }
});

for (const fallo of [400, 401, 403, 404, 500, 'ERR_NETWORK', 'ECONNABORTED']) {
  test(`Q-21: preserva error ${fallo}`, async () => {
    const error = typeof fallo === 'number' ? { response: { status: fallo } } : { code: fallo };
    await assert.rejects(
      crearConsultaEstudiantes({
        get: async () => {
          throw error;
        },
      })(4),
      (e) => e === error,
    );
  });
}
