import assert from 'node:assert/strict';
import test from 'node:test';

import {
  extraerSwagger,
  validarBasePublica,
  verificarServiciosPublicos,
} from '../scripts/verificarServiciosQ27.mjs';

// Especificación sintética solo para probar el verificador; nunca evidencia del backend real.
function specMock() {
  const paths = {};
  for (const [ruta, metodo] of [
    ['/auth/login', 'post'],
    ['/auth/me', 'get'],
    ['/contenidos', 'get'],
    ['/contenidos/{slug}', 'get'],
    ['/lecciones/{id}', 'get'],
    ['/estudiantes/progreso', 'get'],
    ['/glosarios/{materia}', 'get'],
    ['/cuestionarios/{id}/iniciar', 'post'],
    ['/intentos/{id}/responder', 'post'],
    ['/intentos/{id}/finalizar', 'post'],
    ['/docente/cursos', 'get'],
    ['/docente/cursos/{cursoId}/estudiantes', 'get'],
    ['/docente/estudiantes/{estudianteId}/lecciones/{leccionId}', 'get'],
  ])
    paths[ruta] = { [metodo]: { security: [{ BearerAuth: [] }], responses: { 200: {} } } };
  paths['/intentos/{id}/responder'].post.requestBody = {
    content: {
      'application/json': { schema: { required: ['preguntaId', 'opcionSeleccionadaId'] } },
    },
  };
  return { openapi: '3.0.3', info: { version: 'mock' }, paths };
}
function transporte({ spec = specMock(), status = 401, data } = {}) {
  const calls = [];
  return {
    calls,
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      return String(url).includes('swagger-ui-init')
        ? {
            status: 200,
            text: async () =>
              `window.x = {"swaggerDoc":${JSON.stringify(spec)},"customOptions":{}};`,
          }
        : { status, json: async () => (data === undefined ? { error: 'Mock rechazo' } : { data }) };
    },
  };
}
test('extrae el JSON sin ejecutar el JavaScript que lo rodea', () => {
  const original = specMock();
  original.info.description = 'Texto con { } y " comillas';
  const texto = `throw new Error('No ejecutar'); x={"swaggerDoc":${JSON.stringify(original)}};`;
  assert.deepEqual(extraerSwagger(texto), original);
  assert.throws(() => extraerSwagger('sin contrato'));
});
test('rechaza URLs con credenciales, parámetros o hosts no autorizados', () => {
  for (const url of [
    'https://otro.example/api',
    'https://usuario:entrada@backend-virtu.onrender.com/api',
    'https://backend-virtu.onrender.com/api?token=simulado',
    'http://backend-virtu.onrender.com/api',
    'file:///api',
  ])
    assert.throws(() => validarBasePublica(url));
  assert.equal(validarBasePublica('http://localhost:3000/api').hostname, 'localhost');
});
for (const status of [401, 403]) {
  test(`el verificador real solo usa GET sin Authorization y acepta rechazo ${status}`, async () => {
    const mock = transporte({ status });
    const reporte = await verificarServiciosPublicos(mock);
    assert.equal(mock.calls.length, 7);
    assert.ok(
      mock.calls.every(
        (c) => c.options.method === 'GET' && !('Authorization' in c.options.headers),
      ),
    );
    assert.equal(reporte.pruebas.length, 8);
    assert.ok(reporte.pruebas.every((p) => p.estado === 'PASÓ'));
  });
}
test('nunca registra un cuerpo privado aunque un endpoint responda 200', async () => {
  const mock = transporte({ status: 200, data: { nombre: 'dato-privado-simulado' } });
  const reporte = await verificarServiciosPublicos(mock);
  assert.ok(reporte.pruebas.slice(2).every((p) => p.estado === 'FALLÓ'));
  assert.ok(!JSON.stringify(reporte).includes('dato-privado-simulado'));
});
test('sin Swagger se bloquean lecturas en lugar de adivinar endpoints', async () => {
  let calls = 0;
  const reporte = await verificarServiciosPublicos({
    fetchImpl: async () => {
      calls++;
      throw new Error('Mock red');
    },
  });
  assert.equal(calls, 1);
  assert.ok(reporte.pruebas.every((p) => p.estado === 'BLOQUEADO'));
});

test('Swagger HTTP 200 malformado es un fallo de contrato y bloquea las demás lecturas', async () => {
  let calls = 0;
  const reporte = await verificarServiciosPublicos({
    fetchImpl: async () => {
      calls++;
      return { status: 200, text: async () => 'x={"swaggerDoc":{}};' };
    },
  });
  assert.equal(calls, 1);
  assert.equal(reporte.pruebas[0].estado, 'FALLÓ');
  assert.ok(reporte.pruebas.slice(1).every((p) => p.estado === 'BLOQUEADO'));
});
test('no consulta un GET que no tenga seguridad confirmada en el contrato', async () => {
  const spec = specMock();
  delete spec.paths['/auth/me'].get.security;
  const mock = transporte({ spec });
  const reporte = await verificarServiciosPublicos(mock);
  assert.equal(reporte.pruebas.find((p) => p.id === 'P03').estado, 'BLOQUEADO');
  assert.ok(!mock.calls.some((c) => c.url.endsWith('/auth/me')));
});
test('un error de red en un GET queda bloqueado y no aparece como rechazo correcto', async () => {
  const mock = transporte();
  const reporte = await verificarServiciosPublicos({
    fetchImpl: async (url, options) => {
      if (String(url).endsWith('/estudiantes/progreso')) throw new Error('Mock red');
      return mock.fetchImpl(url, options);
    },
  });
  assert.equal(reporte.pruebas.find((p) => p.id === 'P05').estado, 'BLOQUEADO');
});
