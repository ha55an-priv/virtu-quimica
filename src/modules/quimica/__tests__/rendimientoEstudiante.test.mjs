import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { crearConsultaRendimiento } from '../services/rendimientoEstudianteService.js';

test('consulta con GET y señal de cancelación, sin enviar un curso ni alterar el reporte', async () => {
  const data = { estudiante: { id: 15 }, leccion: { id: 31 }, notaVigente: 0, aprobado: false };
  const get = mock.fn(async () => ({ data: { status: 'success', data } }));
  const { signal } = new AbortController();
  const resultado = await crearConsultaRendimiento({ get })('15', 31, { signal });
  assert.deepEqual(get.mock.calls[0].arguments, [
    '/docente/estudiantes/15/lecciones/31',
    { signal },
  ]);
  assert.equal(resultado, data);
});

test('rechaza identificadores inválidos antes de llamar al cliente', async () => {
  const get = mock.fn();
  const consultar = crearConsultaRendimiento({ get });
  for (const id of [undefined, null, true, {}, 0, -1, 1.5, '5/otra', ' 5 ', '9007199254740992']) {
    await assert.rejects(consultar(id, 31), TypeError);
    await assert.rejects(consultar(15, id), TypeError);
  }
  assert.equal(get.mock.callCount(), 0);
});

test('distingue ausencia, forma inválida y reporte de otro estudiante o lección', async () => {
  for (const respuesta of [{ status: 204 }, { data: { status: 'success', data: null } }]) {
    assert.equal(await crearConsultaRendimiento({ get: async () => respuesta })(15, 31), null);
  }
  const consultar = (data) => crearConsultaRendimiento({ get: async () => ({ data }) })(15, 31);
  await assert.rejects(consultar({ status: 'success', data: [] }), /formato/);
  await assert.rejects(consultar({ status: 'success', data: { estudiante: { id: 16 } } }), /otro/);
  await assert.rejects(consultar({ status: 'success', data: { leccion: { id: 32 } } }), /otro/);
});

test('conserva los errores HTTP y de conexión del cliente compartido', async () => {
  for (const fallo of [
    { response: { status: 401 } },
    { response: { status: 403 } },
    { code: 'ERR_NETWORK' },
  ]) {
    const consultar = crearConsultaRendimiento({
      get: async () => {
        throw fallo;
      },
    });
    await assert.rejects(consultar(15, 31), (error) => error === fallo);
  }
});
