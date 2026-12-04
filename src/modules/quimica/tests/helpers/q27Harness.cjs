const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const { jsx } = require('react/jsx-runtime');

// Harness de pruebas, no un renderer nativo. Ejecuta módulos/JSX reales con hooks aislados.
function crearHarness({ root, modules = {}, packages = {} }) {
  const cache = new Map();
  const hooks = new Map();
  let activo;
  let indice = 0;
  const pendientes = [];
  function slot(crear) {
    const valores = hooks.get(activo) ?? [];
    hooks.set(activo, valores);
    const posicion = indice++;
    if (!(posicion in valores)) valores[posicion] = crear();
    return valores[posicion];
  }
  const react = {
    useState: (inicial) => {
      const estado = slot(() => ({ value: typeof inicial === 'function' ? inicial() : inicial }));
      return [
        estado.value,
        (valor) => {
          estado.value = typeof valor === 'function' ? valor(estado.value) : valor;
        },
      ];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo: (factory) => factory(),
    useCallback: (callback) => callback,
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    useEffect: (effect, deps) => {
      const estado = slot(() => ({ deps: null, cleanup: null }));
      if (!estado.deps || !deps || deps.some((dep, i) => !Object.is(dep, estado.deps[i]))) {
        estado.deps = deps;
        pendientes.push(() => {
          estado.cleanup?.();
          estado.cleanup = effect();
        });
      }
    },
  };
  const native = {
    Text: 'Text',
    View: 'View',
    Pressable: 'Pressable',
    TextInput: 'TextInput',
    ScrollView: 'ScrollView',
    ActivityIndicator: 'ActivityIndicator',
    Button: 'Button',
    KeyboardAvoidingView: 'KeyboardAvoidingView',
    Platform: { OS: 'android' },
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    FlatList: (props) =>
      jsx('FlatList', {
        ...props,
        children: props.data.length
          ? props.data.map((item, index) => props.renderItem({ item, index }))
          : props.ListEmptyComponent,
      }),
  };
  const predefined = {
    react,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': native,
    'react-native-safe-area-context': {
      SafeAreaView: 'SafeAreaView',
      SafeAreaProvider: 'SafeAreaProvider',
    },
    '@react-navigation/native-stack': {
      createNativeStackNavigator: () => ({ Navigator: 'StackNavigator', Screen: 'StackScreen' }),
    },
    '@react-navigation/native': { NavigationContainer: 'NavigationContainer' },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-secure-store': {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    },
    ...packages,
  };
  function cargar(entrada) {
    let filename = path.isAbsolute(entrada) ? entrada : path.resolve(root, entrada);
    if (!path.extname(filename))
      filename =
        ['.js', '.jsx', '.json'].map((ext) => filename + ext).find(fs.existsSync) ??
        path.join(filename, 'index.js');
    const relative = path.relative(root, filename).split(path.sep).join('/');
    if (Object.hasOwn(modules, relative)) return modules[relative];
    if (cache.has(filename)) return cache.get(filename);
    if (filename.endsWith('.json')) return JSON.parse(fs.readFileSync(filename, 'utf8'));
    const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
      filename,
      babelrc: false,
      configFile: false,
      plugins: [
        ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
        '@babel/plugin-transform-modules-commonjs',
      ],
    });
    const sandbox = {
      exports: {},
      process,
      console,
      AbortController,
      Array,
      Number,
      Set,
      Map,
      require: (name) => {
        if (Object.hasOwn(predefined, name)) return predefined[name];
        return name.startsWith('.')
          ? cargar(path.resolve(path.dirname(filename), name))
          : require(name);
      },
    };
    cache.set(filename, sandbox.exports);
    vm.runInNewContext(code, sandbox, { filename });
    return sandbox.exports;
  }
  function materializar(elemento) {
    if (Array.isArray(elemento)) return elemento.map(materializar);
    if (!elemento || typeof elemento !== 'object') return elemento;
    if (typeof elemento.type === 'function') {
      const anterior = activo,
        previo = indice;
      activo = elemento.type;
      indice = 0;
      const siguiente = elemento.type(elemento.props);
      activo = anterior;
      indice = previo;
      return materializar(siguiente);
    }
    return {
      ...elemento,
      props: { ...elemento.props, children: materializar(elemento.props?.children) },
    };
  }
  return {
    cargar,
    render: (Component, props = {}) => materializar(jsx(Component, props)),
    flush: async () => {
      while (pendientes.length) pendientes.shift()();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}
function nodos(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodos);
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...nodos(tree.props?.children)];
}
function textos(tree) {
  return nodos(tree)
    .filter((n) => n.type === 'Text')
    .map((n) => [n.props.children].flat().join(''))
    .join('\n');
}
module.exports = { crearHarness, nodos, textos };
