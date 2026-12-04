/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');

// Arnés aislado de hooks: ejecuta los componentes reales sin emular un dispositivo.
module.exports = function crearHarness(servicios = {}) {
  let estados = [],
    efectos = [],
    indice = 0,
    enfocada = true,
    cambios = 0;
  const cache = new Map();
  const memos = [];
  const react = {
    useState(inicial) {
      const posicion = indice++;
      if (!(posicion in estados)) estados[posicion] = inicial;
      return [
        estados[posicion],
        (valor) => {
          cambios++;
          estados[posicion] = typeof valor === 'function' ? valor(estados[posicion]) : valor;
        },
      ];
    },
    useEffect(callback, deps) {
      const posicion = indice++;
      const anterior = efectos[posicion];
      if (!anterior || deps.some((dep, i) => dep !== anterior.deps[i])) {
        efectos[posicion] = { callback, deps, cleanup: anterior?.cleanup, pendiente: true };
      }
    },
    useCallback(callback, deps) {
      const posicion = indice++;
      const anterior = memos[posicion];
      if (!anterior || deps.some((dep, i) => dep !== anterior.deps[i])) {
        memos[posicion] = { callback, deps };
      }
      return memos[posicion].callback;
    },
  };
  const mocks = {
    react,
    '@react-navigation/native': { useIsFocused: () => enfocada },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ActivityIndicator: 'ActivityIndicator' },
    '../../../config/brandTheme': { brandColors: {} },
    '../../../shared/services/authService': { ROLES: { docente: 'DOCENTE' } },
    '../../../shared/components/EducationLayout': Object.fromEntries(
      ['EducationScreen', 'EducationHero', 'EducationAction', 'EducationMessage'].map((name) => [
        name,
        name,
      ]),
    ),
    ...servicios,
  };
  function cargar(filename) {
    if (cache.has(filename)) return cache.get(filename);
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
      AbortController,
      Promise,
      require(name) {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        const base = path.resolve(path.dirname(filename), name);
        const file = [base, base + '.js', base + '.jsx'].find(
          (p) => fs.existsSync(p) && fs.statSync(p).isFile(),
        );
        return cargar(file);
      },
    };
    vm.runInNewContext(code, sandbox, { filename });
    cache.set(filename, sandbox.exports);
    return sandbox.exports;
  }
  return {
    cargar: (nombre) => cargar(path.resolve(__dirname, nombre)).default,
    render(Componente, props) {
      indice = 0;
      return Componente(props);
    },
    efectos() {
      for (const efecto of efectos)
        if (efecto?.pendiente) {
          efecto.cleanup?.();
          efecto.cleanup = efecto.callback();
          efecto.pendiente = false;
        }
    },
    desmontar() {
      efectos.forEach((efecto) => efecto?.cleanup?.());
    },
    enfocar(valor) {
      enfocada = valor;
    },
    cambios: () => cambios,
  };
};

module.exports.nodos = function nodos(elemento) {
  if (Array.isArray(elemento)) return elemento.flatMap(nodos);
  if (!elemento || typeof elemento !== 'object') return [];
  if (typeof elemento.type === 'function') return nodos(elemento.type(elemento.props));
  return [elemento, ...nodos(elemento.props?.children)];
};
