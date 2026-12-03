/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const babel = require('@babel/core');

const sourcePath = path.join(__dirname, 'authService.js');
const { code } = babel.transformSync(fs.readFileSync(sourcePath, 'utf8'), {
  filename: sourcePath,
  babelrc: false,
  configFile: false,
  plugins: ['@babel/plugin-transform-modules-commonjs'],
});

function cargarServicio({ post, get } = {}) {
  const storage = new Map();
  const tokens = [];
  const secureStore = {
    async getItemAsync(key) {
      return storage.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      storage.set(key, value);
    },
    async deleteItemAsync(key) {
      storage.delete(key);
    },
  };
  const httpClient = {
    post:
      post ??
      (async () => {
        throw new Error('POST inesperado');
      }),
    get:
      get ??
      (async () => {
        throw new Error('GET inesperado');
      }),
  };
  const dependencias = {
    'expo-secure-store': secureStore,
    '../../config/apiConfig': { API_BASE_URL: 'https://api.example.test/api' },
    './httpClient': {
      httpClient,
      setAccessToken(token) {
        tokens.push(token);
      },
    },
  };
  const sandbox = {
    exports: {},
    require(nombre) {
      if (!(nombre in dependencias)) throw new Error(`Dependencia inesperada: ${nombre}`);
      return dependencias[nombre];
    },
  };
  vm.runInNewContext(code, sandbox, { filename: sourcePath });
  return { auth: sandbox.exports, storage, tokens };
}

const perfilEstudiante = { id: 7, nombreCompleto: 'Estudiante de prueba', rol: 'ESTUDIANTE' };
const perfilDocente = { id: 8, nombreCompleto: 'Docente de prueba', rol: 'DOCENTE' };
const tokenValido = 'header.payload.signature';

for (const [rol, perfil] of [
  ['estudiante', perfilEstudiante],
  ['docente', perfilDocente],
]) {
  test(`signIn persiste una sesión válida para ${rol}`, async () => {
    const { auth, storage, tokens } = cargarServicio({
      post: async (ruta) => {
        assert.equal(ruta, '/auth/login');
        return { data: { data: { token: tokenValido, usuario: perfil } } };
      },
    });

    const recibido = await auth.signIn('cuenta-prueba', 'contraseña-no-registrada');

    assert.equal(recibido.rol, perfil.rol);
    assert.equal(storage.size, 1);
    assert.equal([...storage.values()][0], tokenValido);
    assert.equal(tokens.at(-1), tokenValido);
  });

  test(`restoreSession restaura el perfil ${rol} validándolo con /auth/me`, async () => {
    const { auth, storage, tokens } = cargarServicio({
      get: async (ruta) => {
        assert.equal(ruta, '/auth/me');
        return { data: { data: perfil } };
      },
    });
    storage.set(
      'virtu.quimica.jwt.68.74.74.70.73.3a.2f.2f.61.70.69.2e.65.78.61.6d.70.6c.65.2e.74.65.73.74.2f.61.70.69',
      tokenValido,
    );
    const controller = new AbortController();

    const recibido = await auth.restoreSession(controller.signal);

    assert.equal(recibido.rol, perfil.rol);
    assert.equal(tokens.at(-1), tokenValido);
  });

  test(`clearSession borra el token local y limpia el token de memoria (${rol})`, async () => {
    const { auth, storage, tokens } = cargarServicio();
    storage.set(
      'virtu.quimica.jwt.68.74.74.70.73.3a.2f.2f.61.70.69.2e.65.78.61.6d.70.6c.65.2e.74.65.73.74.2f.61.70.69',
      tokenValido,
    );

    await auth.clearSession();

    assert.equal(storage.size, 0);
    assert.equal(tokens.at(-1), undefined);
  });
}

test('credenciales incorrectas conservan el 401 y se presentan como rechazo de login', async () => {
  const rechazo = Object.assign(new Error('Unauthorized'), { response: { status: 401 } });
  const { auth, storage } = cargarServicio({
    post: async () => {
      throw rechazo;
    },
  });

  await assert.rejects(auth.signIn('cuenta-prueba', 'incorrecta'), (error) => error === rechazo);
  assert.equal(storage.size, 0);
  assert.match(auth.loginErrorMessage(rechazo), /incorrectos/i);
});

test('rechaza un perfil con rol desconocido antes de persistir sesión', async () => {
  const { auth, storage } = cargarServicio({
    post: async () => ({
      data: { data: { token: tokenValido, usuario: { rol: 'ADMIN' } } },
    }),
  });

  await assert.rejects(auth.signIn('cuenta-prueba', 'secreto'), /rol compatible/i);
  assert.equal(storage.size, 0);
});

test('no restaura si no hay token o si la señal ya fue abortada', async () => {
  let llamadas = 0;
  const { auth } = cargarServicio({
    get: async () => {
      llamadas++;
      return { data: { data: perfilEstudiante } };
    },
  });

  assert.equal(await auth.restoreSession(new AbortController().signal), null);
  const controller = new AbortController();
  controller.abort();
  assert.equal(await auth.restoreSession(controller.signal), null);
  assert.equal(llamadas, 0);
});

test('la navegación presenta inicio por rol y registra rendimiento solo para DOCENTE', () => {
  const navigatorPath = path.join(__dirname, '../../navigation/AppNavigator.jsx');
  const navigator = fs.readFileSync(navigatorPath, 'utf8');

  assert.match(navigator, /ROLES\.estudiante[\s\S]*?QUIMICA_ROUTES\.inicioEstudiante/);
  assert.match(navigator, /ROLES\.docente[\s\S]*?QUIMICA_ROUTES\.inicioDocente/);
  assert.match(
    navigator,
    /\{session\.profile\.rol === ROLES\.docente && \([\s\S]*?QUIMICA_ROUTES\.rendimientoEstudiante/,
  );
  assert.match(navigator, /<UnidadesLeccionesScreen[\s\S]*?rol=\{session\.profile\.rol\}/);
});
