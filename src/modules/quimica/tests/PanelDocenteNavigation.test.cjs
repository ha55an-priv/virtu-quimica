const assert = require('node:assert/strict');
const { test, mock } = require('node:test');
const harness = require('./panelDocenteHarness.cjs');
const { nodos } = harness;

function montar(rol, status = 'signedIn') {
  const logout = mock.fn();
  const h = harness({
    '@react-navigation/native-stack': {
      createNativeStackNavigator: () => ({ Navigator: 'Navigator', Screen: 'Screen' }),
    },
    'react-native': {
      StyleSheet: { create: (s) => s },
      Pressable: 'Pressable',
      Text: 'Text',
      View: 'View',
      Button: 'Button',
      ActivityIndicator: 'ActivityIndicator',
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../app/useSession': {
      __esModule: true,
      default: () => ({ session: { status, profile: { rol, nombreCompleto: 'Prueba' } }, logout }),
    },
    '../config/brandTheme': { brandColors: {}, brandRadius: {} },
    '../config/theme': { spacing: {}, typography: {} },
    '../shared/services/authService': { ROLES: { docente: 'DOCENTE', estudiante: 'ESTUDIANTE' } },
    '../modules/quimica': Object.fromEntries(
      [
        'CatalogoScreen',
        'CursosDocenteScreen',
        'EstudiantesCursoScreen',
        'FichaElementoScreen',
        'InicioDocenteScreen',
        'InicioEstudianteScreen',
        'RendimientoEstudianteScreen',
        'UnidadesLeccionesScreen',
      ].map((name) => [name, name]),
    ),
    './AuthNavigator': { __esModule: true, default: 'AuthNavigator' },
  });
  // Los mocks de módulos ES deben conservar el default como hace Babel.
  const pantalla = h.cargar('../../../navigation/AppNavigator.jsx');
  return { arbol: () => h.render(pantalla, {}), logout };
}

test('integración: rutas docentes exclusivas, contexto de rol y regreso en la misma pila', () => {
  const h = montar('DOCENTE');
  const arbol = h.arbol();
  const pantallas = nodos(arbol).filter((n) => n.type === 'Screen');
  const nombres = pantallas.map((n) => n.props.name);
  assert.equal(arbol.props.initialRouteName, 'InicioDocente');
  for (const nombre of [
    'InicioDocente',
    'CursosDocente',
    'EstudiantesCurso',
    'RendimientoEstudiante',
    'UnidadesLecciones',
    'Catalogo',
  ])
    assert.ok(nombres.includes(nombre));
  for (const nombre of ['CursosDocente', 'EstudiantesCurso', 'RendimientoEstudiante']) {
    const pantalla = pantallas.find((n) => n.props.name === nombre);
    assert.equal(
      pantalla.props.children({ route: { params: { cursoId: 4 } } }).props.rol,
      'DOCENTE',
    );
  }
  arbol.props.screenOptions.headerRight().props.onPress();
  assert.equal(h.logout.mock.callCount(), 1);
});

test('integración: ESTUDIANTE no tiene rutas docentes y conserva catálogo/lecciones', () => {
  const arbol = montar('ESTUDIANTE').arbol();
  const nombres = nodos(arbol)
    .filter((n) => n.type === 'Screen')
    .map((n) => n.props.name);
  assert.equal(arbol.props.initialRouteName, 'InicioEstudiante');
  for (const nombre of [
    'CursosDocente',
    'EstudiantesCurso',
    'RendimientoEstudiante',
    'InicioDocente',
  ])
    assert.ok(!nombres.includes(nombre));
  for (const nombre of ['UnidadesLecciones', 'Catalogo', 'FichaElemento'])
    assert.ok(nombres.includes(nombre));
});

test('integración: sesión cerrada retira toda la pila autenticada', () => {
  const arbol = montar(undefined, 'signedOut').arbol();
  assert.equal(arbol.type, 'AuthNavigator');
});
