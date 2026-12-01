/* global __dirname */
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { crearHarness, nodos, textos } = require('./helpers/q27Harness.cjs');
const root = path.resolve(__dirname, '../../../..');
const nuevo = (options) => crearHarness({ root, ...options });
const servicioAuth = (h) => h.cargar('src/shared/services/authService.js');
const tokenSintetico = ['cabecera', 'cuerpo', 'firma'].join('.'); // No es un JWT real.

for (const rol of ['ESTUDIANTE', 'DOCENTE']) {
  test(`A01 login ${rol}: servicio real y almacenamiento simulado`, async () => {
    let guardado, peticion;
    const h = nuevo({
      packages: {
        'expo-secure-store': {
          setItemAsync: async (key, value) => {
            guardado = { key, value };
          },
        },
      },
    });
    const cliente = h.cargar('src/shared/services/httpClient.js').httpClient;
    cliente.defaults.adapter = async (config) => {
      peticion = config;
      return {
        data: { data: { token: tokenSintetico, usuario: { rol } } },
        status: 200,
        config,
        headers: {},
      };
    };
    assert.equal((await servicioAuth(h).signIn('usuario-simulado', 'entrada-sintetica')).rol, rol);
    assert.equal(guardado.value, tokenSintetico);
    assert.equal(peticion.url, '/auth/login');
    assert.equal(peticion.headers.get('Authorization'), undefined);
  });
}
test('A02 login rechazado o contrato inválido no persisten una sesión', async () => {
  for (const variante of ['rechazo', 'perfil', 'token']) {
    let guardados = 0;
    const h = nuevo({
      packages: {
        'expo-secure-store': {
          setItemAsync: async () => {
            guardados++;
          },
        },
      },
    });
    h.cargar('src/shared/services/httpClient.js').httpClient.defaults.adapter = async (config) => {
      if (variante === 'rechazo')
        throw Object.assign(new Error('Mock HTTP'), { response: { status: 401 }, config });
      return {
        data: {
          data: {
            token: variante === 'token' ? 'invalido' : tokenSintetico,
            usuario: { rol: variante === 'perfil' ? 'OTRO' : 'ESTUDIANTE' },
          },
        },
        status: 200,
        config,
        headers: {},
      };
    };
    await assert.rejects(servicioAuth(h).signIn('usuario-simulado', 'entrada-sintetica'));
    assert.equal(guardados, 0);
  }
});
test('A03 restauración con token consulta /auth/me y sin token no consulta', async () => {
  for (const almacenado of [null, tokenSintetico]) {
    const h = nuevo({
      packages: { 'expo-secure-store': { getItemAsync: async () => almacenado } },
    });
    let llamadas = 0;
    h.cargar('src/shared/services/httpClient.js').httpClient.defaults.adapter = async (config) => {
      llamadas++;
      assert.equal(config.url, '/auth/me');
      assert.equal(config.headers.get('Authorization'), `Bearer ${tokenSintetico}`);
      return { data: { data: { rol: 'ESTUDIANTE' } }, status: 200, config, headers: {} };
    };
    const result = await servicioAuth(h).restoreSession(new AbortController().signal);
    assert.equal(llamadas, almacenado ? 1 : 0);
    assert.equal(result?.rol ?? null, almacenado ? 'ESTUDIANTE' : null);
  }
});
test('A03 cierre elimina almacenamiento y autorización; fallo de borrado se propaga', async () => {
  for (const falla of [false, true]) {
    let borrados = 0;
    const h = nuevo({
      packages: {
        'expo-secure-store': {
          deleteItemAsync: async () => {
            borrados++;
            if (falla) throw new Error('Mock almacenamiento');
          },
        },
      },
    });
    const modulo = h.cargar('src/shared/services/httpClient.js');
    modulo.setAccessToken(tokenSintetico);
    if (falla) await assert.rejects(servicioAuth(h).clearSession());
    else await servicioAuth(h).clearSession();
    assert.equal(borrados, 1);
    modulo.httpClient.defaults.adapter = async (config) => {
      assert.equal(config.headers.get('Authorization'), undefined);
      return { data: {}, status: 200, config, headers: {} };
    };
    await modulo.httpClient.get('/auth/me');
  }
});
test('A04 cliente Axios real notifica rechazo y permite cancelar el observador', async () => {
  const h = nuevo(),
    modulo = h.cargar('src/shared/services/httpClient.js');
  let rechazos = 0;
  modulo.setAccessToken(tokenSintetico);
  const cancelar = modulo.onSessionRejected(() => {
    rechazos++;
  });
  modulo.httpClient.defaults.adapter = async (config) => {
    throw Object.assign(new Error('Mock rechazo'), { config, response: { status: 401 } });
  };
  await assert.rejects(modulo.httpClient.get('/contenidos/quimica'));
  assert.equal(rechazos, 1);
  cancelar();
  await assert.rejects(modulo.httpClient.get('/contenidos/quimica'));
  assert.equal(rechazos, 1);
});
for (const rol of ['ESTUDIANTE', 'DOCENTE']) {
  test(`A05 navegador real registra el inicio ${rol} y las rutas disponibles`, () => {
    const h = nuevo({
      modules: {
        'src/app/useSession.js': {
          __esModule: true,
          default: () => ({
            session: { status: 'signedIn', profile: { rol, nombreCompleto: 'Perfil simulado' } },
            logout: async () => {},
          }),
        },
      },
    });
    const tree = h.render(h.cargar('src/navigation/AppNavigator.jsx').default);
    const rutas = nodos(tree)
      .filter((n) => n.type === 'StackScreen')
      .map((n) => n.props.name);
    assert.ok(rutas.includes(rol === 'ESTUDIANTE' ? 'InicioEstudiante' : 'InicioDocente'));
    for (const ruta of ['Catalogo', 'FichaElemento', 'UnidadesLecciones'])
      assert.ok(rutas.includes(ruta));
    assert.ok(!rutas.includes('CuestionarioSecuencial'));
  });
}
test('A05 sin sesión presenta Login; no permite abrir el stack autenticado', () => {
  const h = nuevo({
    modules: {
      'src/app/useSession.js': {
        __esModule: true,
        default: () => ({ session: { status: 'signedOut' } }),
      },
    },
  });
  const tree = h.render(h.cargar('src/navigation/AppNavigator.jsx').default);
  assert.deepEqual(
    nodos(tree)
      .filter((n) => n.type === 'StackScreen')
      .map((n) => n.props.name),
    ['Login'],
  );
});
for (const nombre of ['InicioEstudianteScreen', 'InicioDocenteScreen']) {
  test(`A06 ${nombre}: acciones reales abren lecciones y catálogo`, () => {
    const h = nuevo(),
      llamadas = [];
    const tree = h.render(h.cargar('src/modules/quimica/screens/PlaceholderScreens.jsx')[nombre], {
      navigation: { navigate: (ruta) => llamadas.push(ruta) },
    });
    for (const etiqueta of ['Lecciones', 'Catálogo de elementos'])
      nodos(tree)
        .find((n) => n.type === 'Pressable' && n.props.accessibilityLabel === etiqueta)
        .props.onPress();
    assert.deepEqual(llamadas, ['UnidadesLecciones', 'Catalogo']);
  });
}
function catalogo() {
  const h = nuevo();
  return { h, Screen: h.cargar('src/modules/quimica/screens/CatalogoConFichaScreen.jsx').default };
}
test('A07 catálogo real sin props: búsqueda y Limpiar atraviesan campo, filtro y listado', () => {
  const { h, Screen } = catalogo();
  const lista = (tree) => nodos(tree).find((n) => n.type === 'FlatList');
  let tree = h.render(Screen, {});
  assert.equal(lista(tree).props.data.length, 118);
  for (const [consulta, simbolo] of [
    ['hid', 'H'],
    ['na', 'Na'],
    ['CAR', 'C'],
  ]) {
    nodos(tree)
      .find((n) => n.type === 'TextInput')
      .props.onChangeText(consulta);
    tree = h.render(Screen, {});
    assert.ok(lista(tree).props.data.some((e) => e.simbolo === simbolo));
  }
  nodos(tree)
    .find((n) => n.type === 'Pressable' && n.props.accessibilityLabel === 'Limpiar búsqueda')
    .props.onPress();
  tree = h.render(Screen, {});
  assert.equal(lista(tree).props.data.length, 118);
});
test('A08 sin coincidencias conserva el buscador y se distingue del catálogo sin registros', () => {
  const { h, Screen } = catalogo();
  let tree = h.render(Screen, {});
  nodos(tree)
    .find((n) => n.type === 'TextInput')
    .props.onChangeText('zzzz');
  tree = h.render(Screen, {});
  assert.match(textos(tree), /No se encontraron elementos/);
  assert.ok(nodos(tree).some((n) => n.type === 'TextInput'));
  const otro = catalogo();
  assert.match(
    textos(otro.h.render(otro.Screen, { elementos: [] })),
    /No hay elementos químicos disponibles/,
  );
});
test('A08 estados de carga y error no se presentan como búsqueda sin coincidencias', () => {
  for (const props of [{ loading: true }, { error: 'Error simulado de catálogo' }]) {
    const { h, Screen } = catalogo();
    const texto = textos(h.render(Screen, props));
    assert.match(texto, props.loading ? /Cargando elementos/ : /Error simulado/);
    assert.doesNotMatch(texto, /No se encontraron elementos/);
  }
});
test('A09 selección del listado real abre la ficha real del mismo elemento y regresa', () => {
  const { h, Screen } = catalogo();
  let seleccion,
    regresos = 0;
  const tree = h.render(Screen, {
    consulta: 'CAR',
    navigation: {
      navigate: (ruta, params) => {
        seleccion = { ruta, params };
      },
    },
  });
  const tarjeta = nodos(tree).find(
    (n) => n.type === 'Pressable' && n.props.accessibilityLabel?.startsWith('Carbono,'),
  );
  assert.ok(tarjeta);
  tarjeta.props.onPress();
  assert.equal(seleccion.ruta, 'FichaElemento');
  const Ficha = h.cargar('src/modules/quimica/screens/FichaElementoScreen.jsx').default;
  const ficha = h.render(Ficha, {
    route: { params: seleccion.params },
    navigation: { goBack: () => regresos++ },
  });
  assert.match(textos(ficha), /Carbono/);
  nodos(ficha)
    .find((n) => n.type === 'Pressable' && n.props.accessibilityLabel === 'Volver')
    .props.onPress();
  assert.equal(regresos, 1);
  assert.match(textos(h.render(Ficha, { elementoId: 'elem-999' })), /Elemento no encontrado/);
});
test('A10 contenido y detalle ejecutan servicios y mappers reales con HTTP simulado', async () => {
  const h = nuevo();
  const cliente = h.cargar('src/shared/services/httpClient.js').httpClient;
  const urls = [];
  cliente.defaults.adapter = async (config) => {
    urls.push(config.url);
    return {
      data: {
        status: 'success',
        data: config.url.startsWith('/contenidos')
          ? { id: 4, slug: 'quimica', nombre: 'Materia simulada', unidades: [] }
          : {
              id: 27,
              titulo: 'Lección simulada',
              definicion: 'Texto simulado',
              ejemplo: 'Ejemplo simulado',
              unidad: { id: 4 },
              tieneCuestionario: false,
            },
      },
      status: 200,
      config,
      headers: {},
    };
  };
  const servicio = h.cargar('src/modules/quimica/services/contenidosService.js');
  assert.equal((await servicio.obtenerContenidoQuimica()).slug, 'quimica');
  assert.equal((await servicio.obtenerLeccion(27)).titulo, 'Lección simulada');
  assert.deepEqual(urls, ['/contenidos/quimica', '/lecciones/27']);
});
test('A10 servicios conservan errores HTTP/red y los mensajes de presentación existentes', async () => {
  const h = nuevo(),
    cliente = h.cargar('src/shared/services/httpClient.js').httpClient;
  const servicio = h.cargar('src/modules/quimica/services/contenidosService.js');
  const mapper = h.cargar('src/modules/quimica/services/contenidoMappers.js');
  for (const fallo of [{ response: { status: 404 } }, { code: 'ERR_NETWORK' }]) {
    const error = Object.assign(new Error('Fallo simulado'), fallo);
    cliente.defaults.adapter = async () => {
      throw error;
    };
    await assert.rejects(servicio.obtenerLeccion(27), (e) => e === error);
    assert.match(
      mapper.mensajeErrorContenido(error),
      fallo.response ? /No se encontró/ : /conectar/,
    );
  }
});
test('A10 unidades y detalle reales: selección local carga la lección sin inventar una ruta', async () => {
  const h = nuevo();
  const cliente = h.cargar('src/shared/services/httpClient.js').httpClient;
  cliente.defaults.adapter = async (config) => ({
    status: 200,
    config,
    headers: {},
    data: {
      status: 'success',
      data: config.url.startsWith('/contenidos')
        ? {
            id: 4,
            unidades: [
              {
                id: 8,
                titulo: 'Unidad simulada',
                lecciones: [{ id: 27, titulo: 'Lección simulada' }],
              },
            ],
          }
        : {
            id: 27,
            titulo: 'Lección simulada',
            definicion: 'Definición simulada',
            ejemplo: 'Ejemplo simulado',
          },
    },
  });
  const Screen = h.cargar('src/modules/quimica/screens/UnidadesLeccionesScreen.jsx').default;
  h.render(Screen, {});
  await h.flush();
  let tree = h.render(Screen, {});
  nodos(tree)
    .find(
      (n) =>
        n.type === 'Pressable' && n.props.accessibilityLabel === 'Abrir lección: Lección simulada',
    )
    .props.onPress();
  h.render(Screen, {});
  await h.flush();
  tree = h.render(Screen, {});
  assert.match(textos(tree), /Definición simulada/);
  assert.match(textos(tree), /Ejemplo simulado/);
});
test('A02 formulario real valida vacío y evita doble envío pendiente', async () => {
  const h = nuevo();
  const Screen = h.cargar('src/modules/quimica/screens/LoginScreen.jsx').default;
  let resolver,
    envios = 0;
  const pendiente = new Promise((resolve) => {
    resolver = resolve;
  });
  const props = {
    onLogin: async () => {
      envios++;
      await pendiente;
    },
  };
  let tree = h.render(Screen, props);
  const enviar = (t) =>
    nodos(t).find(
      (n) =>
        n.type === 'Pressable' &&
        n.props.accessibilityRole === 'button' &&
        n.props.accessibilityState?.busy !== undefined,
    );
  await enviar(tree).props.onPress();
  tree = h.render(Screen, props);
  assert.match(textos(tree), /Ingresa tu usuario y contraseña/);
  assert.equal(envios, 0);
  nodos(tree)
    .find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === 'Usuario')
    .props.onChangeText('usuario-simulado');
  nodos(tree)
    .find((n) => n.type === 'TextInput' && n.props.accessibilityLabel === 'Contraseña')
    .props.onChangeText('entrada-sintetica');
  tree = h.render(Screen, props);
  const primera = enviar(tree).props.onPress();
  enviar(tree).props.onPress();
  assert.equal(envios, 1);
  assert.equal(enviar(h.render(Screen, props)).props.disabled, true);
  resolver();
  await primera;
});
