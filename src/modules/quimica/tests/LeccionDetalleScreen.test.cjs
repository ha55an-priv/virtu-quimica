/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

// Render aislado del JSX real. No es una prueba en dispositivo ni una llamada HTTP real.
const progreso = import('../services/progresoLeccion.js');
const filename = path.join(__dirname, '../screens/LeccionDetalleScreen.jsx');
const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename,
  babelrc: false,
  configFile: false,
  plugins: [
    ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
    '@babel/plugin-transform-modules-commonjs',
  ],
});

const ciclo = () => new Promise((resolve) => setImmediate(resolve));

async function montarPantalla({ obtenerLeccion, marcarEstudiada }) {
  const modulos = await progreso;
  let estados = [];
  let referencias = [];
  let indice;
  let indiceRef;
  let efecto;
  const dependencias = {
    react: {
      useEffect: (callback) => {
        efecto = callback;
      },
      useRef: (inicial) => {
        const posicion = indiceRef++;
        if (!(posicion in referencias)) referencias[posicion] = { current: inicial };
        return referencias[posicion];
      },
      useState: (inicial) => {
        const posicion = indice++;
        if (!(posicion in estados)) estados[posicion] = inicial;
        return [
          estados[posicion],
          (valor) => {
            estados[posicion] = typeof valor === 'function' ? valor(estados[posicion]) : valor;
          },
        ];
      },
    },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      ActivityIndicator: 'ActivityIndicator',
      Pressable: 'Pressable',
      ScrollView: 'ScrollView',
      Text: 'Text',
      View: 'View',
      StyleSheet: { create: (styles) => styles },
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../../../config/brandTheme': {
      brandColors: {},
      brandRadius: {},
      brandShadow: {},
    },
    '../../../config/theme': { spacing: {}, typography: {} },
    '../components/EstadoProgresoLeccion': (props) => {
      const texto = modulos.textoEstadoLeccion(props.leccion) ?? 'sin estado';
      return require('react').createElement('Text', null, texto);
    },
    '../services/contenidoMappers': {
      mensajeErrorContenido: (error) => error?.message ?? 'Error de contenido',
    },
    '../services/contenidosService': { obtenerLeccion },
    '../services/progresoLeccion': modulos,
    '../services/progresoLeccionService': { marcarLeccionEstudiada: marcarEstudiada },
  };
  const sandbox = { exports: {}, AbortController, require: (name) => dependencias[name] };
  vm.runInNewContext(code, sandbox, { filename });

  function render(elemento) {
    indice = 0;
    indiceRef = 0;
    return elemento.type(elemento.props);
  }

  return {
    abrir(props = {}) {
      return { type: sandbox.exports.default, props };
    },
    render,
    iniciarEfecto: () => efecto(),
  };
}

function nodos(elemento) {
  if (Array.isArray(elemento)) return elemento.flatMap(nodos);
  if (!elemento || typeof elemento !== 'object') return [];
  if (typeof elemento.type === 'function') return nodos(elemento.type(elemento.props));
  return [elemento, ...nodos(elemento.props?.children)];
}

function textos(elemento) {
  return nodos(elemento)
    .filter((nodo) => nodo.type === 'Text')
    .map((nodo) => [nodo.props.children].flat().join(''))
    .join('\n');
}

function boton(elemento, etiqueta) {
  return nodos(elemento).find(
    (nodo) => nodo.type === 'Pressable' && nodo.props.accessibilityLabel === etiqueta,
  );
}

const leccion = { id: 4, titulo: 'Enlaces Covalentes e Iónicos', tieneCuestionario: false };
const detalleBase = {
  id: 4,
  titulo: 'Enlaces Covalentes e Iónicos',
  definicion: 'Definición real',
  ejemplo: 'Ejemplo real',
  unidad: { id: 4, titulo: 'Enlaces químicos' },
  tieneCuestionario: false,
  estadoEstudiante: 'PENDIENTE',
};

async function cargar(pantalla, vista) {
  pantalla.render(vista);
  const cancelar = pantalla.iniciarEfecto();
  await ciclo();
  return cancelar;
}

test('muestra el estado oficial y permite marcar solo una lección sin cuestionario', async () => {
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => detalleBase,
    marcarEstudiada: async () => ({}),
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
  assert.ok(nodos(pantalla.render(vista)).some((nodo) => nodo.type === 'ActivityIndicator'));
  const cancelar = await cargar(pantalla, vista);

  const arbol = pantalla.render(vista);
  assert.match(textos(arbol), /Pendiente/);
  const accion = boton(arbol, 'Marcar lección como estudiada');
  assert.ok(accion);
  assert.equal(accion.props.disabled, false);
  cancelar();
});

test('el marcado aplica el ESTUDIADO que confirmó el servidor y avisa al listado', async () => {
  let recibido;
  let llamadas = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => detalleBase,
    marcarEstudiada: async (id) => {
      llamadas++;
      assert.equal(id, 4);
      return { leccionId: 4, estado: 'ESTUDIADO' };
    },
  });
  const vista = pantalla.abrir({
    leccion,
    rol: 'ESTUDIANTE',
    onLeccionActualizada: (actualizacion) => {
      recibido = actualizacion;
    },
  });
  const cancelar = await cargar(pantalla, vista);

  boton(pantalla.render(vista), 'Marcar lección como estudiada').props.onPress();
  await ciclo();
  const arbol = pantalla.render(vista);
  assert.equal(llamadas, 1);
  assert.match(textos(arbol), /Estudiada/);
  assert.match(textos(arbol), /El servidor registró esta lección como estudiada/);
  assert.equal(boton(arbol, 'Marcar lección como estudiada'), undefined);
  assert.deepEqual(recibido, { leccionId: 4, estado: 'ESTUDIADO' });
  cancelar();
});

test('una lección con cuestionario no ofrece marcado manual', async () => {
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({
      ...detalleBase,
      tieneCuestionario: true,
      cuestionarioId: 30001,
    }),
    marcarEstudiada: async () => {
      throw new Error('no debería llamarse');
    },
  });
  const vista = pantalla.abrir({
    leccion: { ...leccion, tieneCuestionario: true },
    rol: 'ESTUDIANTE',
  });
  const cancelar = await cargar(pantalla, vista);

  const arbol = pantalla.render(vista);
  assert.match(textos(arbol), /Pendiente · cuestionario/);
  assert.match(textos(arbol), /4 respuestas correctas de 5/);
  assert.equal(boton(arbol, 'Marcar lección como estudiada'), undefined);
  cancelar();
});

test('una cuenta DOCENTE ve el estado pero no puede marcar progreso ajeno', async () => {
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => detalleBase,
    marcarEstudiada: async () => ({}),
  });
  const vista = pantalla.abrir({ leccion, rol: 'DOCENTE' });
  const cancelar = await cargar(pantalla, vista);

  const arbol = pantalla.render(vista);
  assert.match(textos(arbol), /Pendiente/);
  assert.match(textos(arbol), /cuentas de estudiante/);
  assert.equal(boton(arbol, 'Marcar lección como estudiada'), undefined);
  cancelar();
});

test('un 400 del backend conserva PENDIENTE y no inventa una aprobación', async () => {
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => detalleBase,
    marcarEstudiada: async () => {
      throw { response: { status: 400 } };
    },
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);

  boton(pantalla.render(vista), 'Marcar lección como estudiada').props.onPress();
  await ciclo();
  const arbol = pantalla.render(vista);
  assert.match(textos(arbol), /no se puede marcar manualmente/i);
  assert.match(textos(arbol), /Pendiente/);
  assert.doesNotMatch(textos(arbol), /Estudiada/);
  assert.ok(boton(arbol, 'Marcar lección como estudiada'));
  cancelar();
});
