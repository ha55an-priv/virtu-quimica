import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  httpClient,
  onSessionRejected,
  setAccessToken,
} from '../../../shared/services/httpClient.js';
import { obtenerCursos } from '../services/cursosDocenteService.js';
import { obtenerEstudiantes } from '../services/estudiantesCursoService.js';

test('integración: ambos servicios usan el Bearer existente y 401 conserva cierre de sesión', async () => {
  const anterior = httpClient.defaults.adapter;
  let rechazos = 0;
  const quitar = onSessionRejected(() => {
    rechazos++;
  });
  const rutas = [];
  try {
    setAccessToken('token-simulado-solo-prueba');
    httpClient.defaults.adapter = async (config) => {
      assert.equal(config.headers.get('Authorization'), 'Bearer token-simulado-solo-prueba');
      assert.equal(config.timeout, 30000);
      rutas.push(config.url);
      return {
        status: 200,
        config,
        data: {
          status: 'success',
          data:
            config.url === '/docente/cursos' ? [{ id: 4 }] : { curso: { id: 4 }, estudiantes: [] },
        },
      };
    };
    await obtenerCursos();
    await obtenerEstudiantes(4);
    assert.deepEqual(rutas, ['/docente/cursos', '/docente/cursos/4/estudiantes']);
    for (const status of [403, 401]) {
      httpClient.defaults.adapter = async (config) => {
        throw { config, response: { status } };
      };
      await assert.rejects(obtenerCursos(), (e) => e.response.status === status);
    }
    assert.equal(rechazos, 1);
  } finally {
    quitar();
    setAccessToken();
    httpClient.defaults.adapter = anterior;
  }
});
