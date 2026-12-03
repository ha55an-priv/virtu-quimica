const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const { jsx } = require('react/jsx-runtime');

// Solo pruebas: JSX real con hooks/primitivas simulados. No es React Native ni Android.
// Identidad por posición/tipo/key y limpieza explícita para probar cambios de contexto.
function crearHarness({ root, modules = {}, packages = {} }) {
  const cache = new Map();
  const instances = new Map();
  const types = new WeakMap();
  let nextType = 0;
  let active;
  let index;
  let visited;
  const effects = [];
  function slot(factory) {
    const position = index++;
    if (!(position in active.slots)) active.slots[position] = factory();
    return active.slots[position];
  }
  const react = {
    useState: (initial) => {
      const state = slot(() => ({ value: typeof initial === 'function' ? initial() : initial }));
      return [
        state.value,
        (value) => (state.value = typeof value === 'function' ? value(state.value) : value),
      ];
    },
    useRef: (value) => slot(() => ({ current: value })),
    useMemo: (factory) => factory(),
    useCallback: (callback) => callback,
    useEffect: (callback, deps) => {
      const state = slot(() => ({ deps: undefined }));
      if (
        !state.deps ||
        !deps ||
        deps.length !== state.deps.length ||
        deps.some((v, i) => !Object.is(v, state.deps[i]))
      ) {
        state.deps = deps;
        const owner = active;
        effects.push(() => {
          if (!owner.mounted) return;
          state.cleanup?.();
          state.cleanup = callback();
        });
      }
    },
  };
  const native = Object.fromEntries(
    [
      'View',
      'Text',
      'Pressable',
      'TextInput',
      'ActivityIndicator',
      'ScrollView',
      'KeyboardAvoidingView',
      'Button',
    ].map((name) => [name, name]),
  );
  Object.assign(native, {
    Platform: { OS: 'android' }, // Valor sintético para la rama de presentación, no dispositivo.
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    FlatList: (props) =>
      jsx('FlatList', {
        ...props,
        children: props.data.length
          ? props.data.map((item, index) =>
              jsx('Row', { children: props.renderItem({ item, index }) }, String(item.id ?? index)),
            )
          : props.ListEmptyComponent,
      }),
  });
  const dependencies = {
    react,
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': native,
    'react-native-safe-area-context': {
      SafeAreaView: 'SafeAreaView',
      SafeAreaProvider: 'SafeAreaProvider',
    },
    '@react-navigation/native': { NavigationContainer: 'NavigationContainer' },
    '@react-navigation/native-stack': {
      createNativeStackNavigator: () => ({ Navigator: 'StackNavigator', Screen: 'StackScreen' }),
    },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-secure-store': {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    },
    ...packages,
  };
  function cargar(entry) {
    let filename = path.resolve(root, entry);
    if (!path.extname(filename))
      filename =
        ['.js', '.jsx', '.json'].map((ext) => filename + ext).find(fs.existsSync) ??
        path.join(filename, 'index.js');
    const relative = path.relative(root, filename).split(path.sep).join('/');
    if (Object.hasOwn(modules, relative)) return modules[relative];
    if (cache.has(filename)) return cache.get(filename);
    if (filename.endsWith('.json')) return JSON.parse(fs.readFileSync(filename, 'utf8'));
    const { code } = babel.transformFileSync(filename, {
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
      Object,
      Map,
      Set,
      require: (name) =>
        Object.hasOwn(dependencies, name)
          ? dependencies[name]
          : name.startsWith('.')
            ? cargar(path.resolve(path.dirname(filename), name))
            : require(name),
    };
    cache.set(filename, sandbox.exports);
    vm.runInNewContext(code, sandbox, { filename });
    return sandbox.exports;
  }
  function materializar(element, position) {
    if (Array.isArray(element))
      return element.map((child, i) => materializar(child, `${position}/${child?.key ?? i}`));
    if (!element || typeof element !== 'object') return element;
    if (typeof element.type === 'function') {
      if (!types.has(element.type)) types.set(element.type, nextType++);
      const key = `${position}:${types.get(element.type)}:${element.key ?? ''}`;
      const instance = instances.get(key) ?? { slots: [], mounted: true };
      instances.set(key, instance);
      visited.add(key);
      const previous = active,
        previousIndex = index;
      active = instance;
      index = 0;
      const child = element.type(element.props);
      active = previous;
      index = previousIndex;
      return materializar(child, key);
    }
    return {
      ...element,
      props: {
        ...element.props,
        children: materializar(element.props?.children, `${position}/children`),
      },
    };
  }
  function render(Component, props = {}) {
    visited = new Set();
    const tree = materializar(Component ? jsx(Component, props) : null, 'root');
    for (const [key, instance] of instances) {
      if (visited.has(key)) continue;
      instance.mounted = false;
      for (const state of instance.slots) state.cleanup?.();
      instances.delete(key);
    }
    return tree;
  }
  return {
    cargar,
    render,
    flush: async () => {
      while (effects.length) effects.shift()();
      await new Promise((resolve) => setImmediate(resolve));
    },
    unmount: () => render(null),
  };
}
function nodos(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodos);
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...nodos(tree.props?.children)];
}
function textos(tree) {
  const text = (v) =>
    Array.isArray(v)
      ? v.map(text).join('')
      : v && typeof v === 'object'
        ? text(v.props?.children)
        : v == null || typeof v === 'boolean'
          ? ''
          : String(v);
  return nodos(tree)
    .filter((node) => node.type === 'Text')
    .map((node) => text(node.props.children))
    .join('\n');
}
module.exports = { crearHarness, nodos, textos };
