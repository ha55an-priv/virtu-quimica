/* global __dirname */
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { crearHarness, nodos, textos } = require('./helpers/q32Harness.cjs');
const root = path.resolve(__dirname, '../../../..');
const tokenSintetico = ['cabecera', 'cuerpo', 'firma'].join('.'); // No es un JWT real.
const props = { rol: 'DOCENTE', route: { params: { cursoId: '41', estudianteId: '77' } } };
const reporte = () => ({
  estudiante: { id: 77, nombreCompleto: 'Estudiante simulado' },
  leccion: { id: 95, titulo: 'Lección simulada A' },
  estadoLeccion: 'ESTUDIADO',
  notaVigente: 8,
  aprobado: true,
  aciertosTotales: 4,
  desaciertosTotales: 1,
  fechaEjecucion: '2026-12-01T12:00:00.000Z',
  detallePreguntas: [
    {
      preguntaId: 1,
      enunciado: 'Pregunta simulada',
      acerto: false,
      respuestaDadaTexto: 'Opción simulada A',
      respuestaCorrectaTexto: 'Opción simulada B',
      solucionExplicacion: 'Explicación simulada',
    },
  ],
});
const contenido = () => ({
  id: 1,
  slug: 'quimica',
  unidades: [
    {
      id: 10,
      titulo: 'Unidad simulada',
      lecciones: [
        { id: 95, titulo: 'Lección simulada A' },
        { id: 96, titulo: 'Lección simulada B' },
      ],
    },
  ],
});
function respuesta(config, data, status = 200) {
  return { config, status, headers: {}, data: { status: 'success', data } };
}
function diferida() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
function entorno({ responder, packages, modules } = {}) {
  const h = crearHarness({ root, packages, modules });
  const llamadas = [];
  const http = h.cargar('src/shared/services/httpClient.js');
  http.httpClient.defaults.adapter = async (config) => {
    llamadas.push(config);
    if (responder) return responder(config);
    if (config.url === '/contenidos/quimica') return respuesta(config, contenido());
    if (config.url === '/docente/estudiantes/77/lecciones/95') return respuesta(config, reporte());
    throw new Error('Solicitud no simulada: ' + config.url);
  };
  const Screen = h.cargar('src/modules/quimica/screens/RendimientoEstudianteScreen.jsx').default;
  return { h, http, llamadas, Screen, render: (p = props) => h.render(Screen, p) };
}
function boton(tree, label) {
  const button = nodos(tree).find(
    (n) => n.type === 'Pressable' && n.props.accessibilityLabel === label,
  );
  assert.ok(button, `Falta el control: ${label}`);
  return button;
}
async function elegir(e, titulo = 'Lección simulada A') {
  e.render();
  await e.h.flush();
  const tree = e.render();
  boton(tree, `Abrir lección: ${titulo}`).props.onPress();
  const carga = e.render();
  await e.h.flush();
  return { carga, tree: e.render() };
}

test('A01 login DOCENTE: servicio, Axios y SecureStore simulados conservan el rol', async () => {
  const guardados = [];
  const e = entorno({
    packages: {
      'expo-secure-store': { setItemAsync: async (key, value) => guardados.push({ key, value }) },
    },
    responder: async (config) =>
      respuesta(config, { token: tokenSintetico, usuario: { rol: 'DOCENTE' } }),
  });
  const auth = e.h.cargar('src/shared/services/authService.js');
  assert.equal((await auth.signIn('docente-simulado', 'entrada-sintetica')).rol, 'DOCENTE');
  assert.equal(guardados[0].value, tokenSintetico);
  assert.equal(e.llamadas[0].url, '/auth/login');
  assert.equal(e.llamadas[0].method, 'post');
  assert.equal(e.llamadas[0].headers.get('Authorization'), undefined);
});

test('A02 formulario real rechaza vacío y presenta el 401 del servicio sin guardar sesión', async () => {
  let guardados = 0;
  const e = entorno({
    packages: { 'expo-secure-store': { setItemAsync: async () => guardados++ } },
    responder: async (config) => {
      throw Object.assign(new Error('Rechazo simulado'), { response: { status: 401 }, config });
    },
  });
  const Login = e.h.cargar('src/modules/quimica/screens/LoginScreen.jsx').default;
  const loginProps = { onLogin: e.h.cargar('src/shared/services/authService.js').signIn };
  const enviar = (tree) =>
    nodos(tree).find(
      (n) => n.type === 'Pressable' && n.props.accessibilityState?.busy !== undefined,
    );
  let tree = e.h.render(Login, loginProps);
  await enviar(tree).props.onPress();
  assert.match(textos(e.h.render(Login, loginProps)), /Ingresa tu usuario y contraseña/);
  assert.equal(e.llamadas.length, 0);
  for (const [label, value] of [
    ['Usuario', 'docente-simulado'],
    ['Contraseña', 'entrada-sintetica'],
  ])
    nodos(tree)
      .find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === label)
      .props.onChangeText(value);
  tree = e.h.render(Login, loginProps);
  await enviar(tree).props.onPress();
  assert.match(textos(e.h.render(Login, loginProps)), /Usuario o contraseña incorrectos/);
  assert.equal(guardados, 0);
  assert.equal(e.llamadas.length, 1);
});

for (const rol of ['DOCENTE', 'ESTUDIANTE']) {
  test(`A03 ruta de rendimiento registrada según el rol ${rol}`, () => {
    const e = entorno({
      modules: {
        'src/app/useSession.js': {
          __esModule: true,
          default: () => ({ session: { status: 'signedIn', profile: { rol } } }),
        },
      },
    });
    const tree = e.h.render(e.h.cargar('src/navigation/AppNavigator.jsx').default);
    const routes = nodos(tree).filter((n) => n.type === 'StackScreen');
    const rendimiento = routes.find((n) => n.props.name === 'RendimientoEstudiante');
    assert.equal(Boolean(rendimiento), rol === 'DOCENTE');
    if (rendimiento) {
      const child = rendimiento.props.children({ route: props.route });
      assert.equal(child.props.rol, 'DOCENTE');
      assert.equal(child.props.route.params.estudianteId, '77');
    }
    assert.equal(e.llamadas.length, 0);
  });
}

test('A04 rol ajeno o contexto inválido no disparan ninguna consulta académica', async () => {
  for (const p of [
    { ...props, rol: 'ESTUDIANTE' },
    { rol: 'DOCENTE' },
    { ...props, route: { params: { cursoId: 41, estudianteId: '77/otra' } } },
  ]) {
    const e = entorno();
    assert.match(textos(e.render(p)), /Acceso no autorizado|Faltan datos/);
    await e.h.flush();
    assert.equal(e.llamadas.length, 0);
  }
});

test('A05 pantalla y servicio reales conservan resumen, detalle, fecha y aprobación suministrados', async () => {
  const e = entorno();
  const { tree } = await elegir(e);
  const text = textos(tree);
  for (const expected of [
    'Estudiante simulado',
    'Lección simulada A',
    'Nota vigente\n8',
    'Aciertos\n4',
    'Desaciertos\n1',
    'Aprobado',
    'Progreso de la lección: Estudiada',
    'Pregunta simulada',
    'Incorrecta',
    'Respuesta del estudiante: Opción simulada A',
    'Respuesta correcta: Opción simulada B',
    'Explicación simulada',
    new Date(reporte().fechaEjecucion).toLocaleString(),
  ])
    assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(text, /promedio|porcentaje|intentos/i);
});

test('A05 aprobación oficial no se recalcula a partir de los aciertos suministrados', async () => {
  const e = entorno({
    responder: async (c) =>
      respuesta(
        c,
        c.url.startsWith('/contenidos')
          ? contenido()
          : { ...reporte(), aprobado: false, notaVigente: 0, aciertosTotales: 5 },
      ),
  });
  const { tree } = await elegir(e);
  assert.match(textos(tree), /Reprobado/);
  assert.match(textos(tree), /Nota vigente\n0/);
  assert.doesNotMatch(textos(tree), /\nAprobado\n/);
});

for (const variante of ['204', 'null', 'vacio']) {
  test(`A06 ausencia simulada ${variante} no fabrica progreso o nota`, async () => {
    const e = entorno({
      responder: async (c) =>
        c.url.startsWith('/contenidos')
          ? respuesta(c, contenido())
          : variante === '204'
            ? { config: c, status: 204, headers: {} }
            : respuesta(c, variante === 'null' ? null : {}),
    });
    const { tree } = await elegir(e);
    assert.match(textos(tree), /Sin información de rendimiento/);
    assert.doesNotMatch(textos(tree), /Nota vigente|Aprobado|Reprobado|Aciertos/);
  });
}

for (const status of [401, 403, 404, 500]) {
  test(`A07 error HTTP ${status} en reporte: mensaje y reintento apropiados`, async () => {
    const e = entorno({
      responder: async (c) => {
        if (c.url.startsWith('/contenidos')) return respuesta(c, contenido());
        throw Object.assign(new Error('HTTP simulado'), { response: { status }, config: c });
      },
    });
    const { tree } = await elegir(e);
    assert.match(
      textos(tree),
      status === 401 || status === 403
        ? /Acceso no autorizado/
        : status === 404
          ? /No se encontró/
          : /No se pudo consultar el rendimiento/,
    );
    assert.equal(
      nodos(tree).some((n) => n.props.accessibilityLabel === 'Reintentar'),
      status !== 401 && status !== 403,
    );
    assert.doesNotMatch(textos(tree), /Sin información de rendimiento/);
  });
}

for (const code of ['ERR_NETWORK', 'ECONNABORTED']) {
  test(`A07 ${code}: reintento conserva IDs y reemplaza el error con reporte`, async () => {
    let fallo = true;
    const e = entorno({
      responder: async (c) => {
        if (c.url.startsWith('/contenidos')) return respuesta(c, contenido());
        if (fallo) throw Object.assign(new Error('Fallo simulado'), { code, config: c });
        return respuesta(c, reporte());
      },
    });
    const { tree } = await elegir(e);
    assert.match(textos(tree), code === 'ERR_NETWORK' ? /No se pudo conectar/ : /tardó demasiado/);
    fallo = false;
    boton(tree, 'Reintentar').props.onPress();
    assert.match(textos(e.render()), /Cargando rendimiento/);
    await e.h.flush();
    assert.match(textos(e.render()), /Nota vigente\n8/);
    assert.deepEqual(
      e.llamadas.slice(1).map((c) => c.url),
      Array(2).fill('/docente/estudiantes/77/lecciones/95'),
    );
  });
}

test('A08 mientras el reporte está pendiente se muestra carga y no un vacío prematuro', async () => {
  const pendiente = diferida();
  const e = entorno({
    responder: async (c) =>
      c.url.startsWith('/contenidos')
        ? respuesta(c, contenido())
        : pendiente.promise.then((data) => respuesta(c, data)),
  });
  const { tree } = await elegir(e);
  assert.match(textos(tree), /Cargando rendimiento/);
  assert.ok(nodos(tree).some((n) => n.props.accessibilityState?.busy));
  assert.doesNotMatch(textos(tree), /Sin información/);
  pendiente.resolve(reporte());
  await e.h.flush();
  assert.match(textos(e.render()), /Resumen académico/);
});

test('A09 consultas académicas de selección/reporte solo usan GET y no presentan edición', async () => {
  const e = entorno();
  e.http.setAccessToken(tokenSintetico);
  const { carga, tree } = await elegir(e);
  for (const view of [carga, tree])
    assert.ok(!nodos(view).some((n) => ['TextInput', 'Switch'].includes(n.type)));
  assert.deepEqual(
    nodos(tree)
      .filter((n) => n.type === 'Pressable')
      .map((n) => n.props.accessibilityLabel),
    ['Elegir otra lección'],
  );
  assert.equal(e.llamadas.length, 2);
  assert.ok(e.llamadas.every((c) => c.method === 'get' && c.data === undefined));
  assert.ok(e.llamadas.every((c) => c.headers.get('Authorization') === `Bearer ${tokenSintetico}`));
});

test('A10 contexto curso no se envía al reporte; se envían estudiante y lección seleccionados', async () => {
  const e = entorno();
  await elegir(e);
  assert.deepEqual(
    e.llamadas.map((c) => c.url),
    ['/contenidos/quimica', '/docente/estudiantes/77/lecciones/95'],
  );
  assert.ok(e.llamadas.every((c) => !c.params && !c.url.includes('41')));
});

for (const entidad of ['estudiante', 'leccion']) {
  test(`A10 respuesta de otro ${entidad} no se presenta como reporte del seleccionado`, async () => {
    const e = entorno({
      responder: async (c) =>
        respuesta(
          c,
          c.url.startsWith('/contenidos') ? contenido() : { ...reporte(), [entidad]: { id: 999 } },
        ),
    });
    const { tree } = await elegir(e);
    assert.match(textos(tree), /No se pudo consultar el rendimiento/);
    assert.doesNotMatch(textos(tree), /Resumen académico|Nota vigente/);
  });
}

test('A11 volver al selector cancela la petición anterior y una respuesta tardía no invade otra lección', async () => {
  const pendiente = diferida();
  const e = entorno({
    responder: async (c) =>
      c.url.startsWith('/contenidos')
        ? respuesta(c, contenido())
        : c.url.endsWith('/95')
          ? pendiente.promise.then((data) => respuesta(c, data))
          : respuesta(c, { ...reporte(), leccion: { id: 96 }, notaVigente: 6 }),
  });
  const { tree } = await elegir(e);
  const original = e.llamadas[1];
  boton(tree, 'Elegir otra lección').props.onPress();
  e.render();
  await e.h.flush();
  assert.equal(original.signal.aborted, true);
  boton(e.render(), 'Abrir lección: Lección simulada B').props.onPress();
  e.render();
  await e.h.flush();
  assert.match(textos(e.render()), /Nota vigente\n6/);
  pendiente.resolve(reporte());
  await e.h.flush();
  assert.match(textos(e.render()), /Lección simulada B/);
  assert.doesNotMatch(textos(e.render()), /Nota vigente\n8/);
});

test('A11 desmontar Q-22 aborta el reporte pendiente', async () => {
  const pendiente = diferida();
  const e = entorno({
    responder: async (c) =>
      c.url.startsWith('/contenidos')
        ? respuesta(c, contenido())
        : pendiente.promise.then((data) => respuesta(c, data)),
  });
  await elegir(e);
  e.h.unmount();
  assert.equal(e.llamadas[1].signal.aborted, true);
  pendiente.resolve(reporte());
  await e.h.flush();
});

test('A12 selector sin unidades presenta vacío y no consulta rendimiento', async () => {
  const e = entorno({ responder: async (c) => respuesta(c, { unidades: [] }) });
  assert.match(textos(e.render()), /Cargando unidades/);
  await e.h.flush();
  assert.match(textos(e.render()), /Sin unidades registradas/);
  assert.equal(e.llamadas.length, 1);
});

test('A12 error del selector real se recupera sin inventar lecciones', async () => {
  let fallo = true;
  const e = entorno({
    responder: async (c) => {
      if (fallo) throw Object.assign(new Error('Red simulada'), { code: 'ERR_NETWORK', config: c });
      return respuesta(c, contenido());
    },
  });
  e.render();
  await e.h.flush();
  let tree = e.render();
  assert.match(textos(tree), /No se pudieron cargar las unidades/);
  fallo = false;
  boton(tree, 'Reintentar carga de unidades').props.onPress();
  e.render();
  await e.h.flush();
  tree = e.render();
  boton(tree, 'Abrir lección: Lección simulada A');
  assert.ok(e.llamadas.every((c) => c.url === '/contenidos/quimica'));
});
