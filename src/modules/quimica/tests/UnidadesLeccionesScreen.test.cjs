/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

// Render aislado del listado real. La navegación al detalle se simula como un nodo.
const progreso = import('../services/progresoLeccion.js');
const filename = path.join(__dirname, '../screens/UnidadesLeccionesScreen.jsx');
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

async function montarPantalla({ cargarContenido }) {
  const modulos = await progreso;
  let estados = [];
  let indice;
  let efecto;
  const dependencias = {
    react: {
      useEffect: (callback) => {
        efecto = callback;
      },
      useMemo: (factory) => factory(),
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
      FlatList: 'FlatList',
      Pressable: 'Pressable',
      StyleSheet: { create: (styles) => styles },
      Text: 'Text',
      View: 'View',
    },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    '../../../config/brandTheme': { brandColors: {}, brandRadius: {}, brandShadow: {} },
    '../../../config/theme': { spacing: {}, typography: {} },
    '../../../shared/components/EducationLayout': { EducationHero: 'EducationHero' },
    '../components/ChemistryIcon': 'ChemistryIcon',
    '../components/EstadoProgresoLeccion': (props) => {
      const texto = modulos.textoEstadoLeccion(props.leccion) ?? 'sin estado';
      return require('react').createElement('Text', null, texto);
    },
    '../services/contenidoMappers': { mensajeErrorContenido: () => 'Error de contenido' },
    '../services/contenidosService': { obtenerContenidoQuimica: cargarContenido },
    '../services/progresoLeccion': modulos,
    './LeccionDetalleScreen': 'LeccionDetalleScreen',
  };
  const sandbox = { exports: {}, AbortController, require: (name) => dependencias[name] };
  vm.runInNewContext(code, sandbox, { filename });

  function render(elemento) {
    indice = 0;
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

const contenido = {
  unidades: [
    {
      id: 4,
      titulo: 'Enlaces químicos',
      descripcion: 'Unidad real',
      orden: 1,
      estadoUnidad: 'PENDIENTE',
      totalLecciones: 1,
      lecciones: [
        {
          id: 4,
          titulo: 'Enlaces Covalentes e Iónicos',
          orden: 1,
          unidadId: 4,
          tieneCuestionario: false,
          cuestionarioId: null,
          estado: 'PENDIENTE',
        },
      ],
    },
  ],
};

async function cargar(pantalla, vista) {
  pantalla.render(vista);
  const cancelar = pantalla.iniciarEfecto();
  await ciclo();
  return cancelar;
}

test('muestra el estado de la unidad y de cada lección informado por el servidor', async () => {
  const pantalla = await montarPantalla({ cargarContenido: async () => contenido });
  const vista = pantalla.abrir({ rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);

  const arbol = pantalla.render(vista);
  const lista = nodos(arbol).find((nodo) => nodo.type === 'FlatList');
  const unidad = lista.props.renderItem({ item: contenido.unidades[0] });
  const contenidoUnidad = textos(unidad);
  assert.match(contenidoUnidad, /Unidad pendiente/);
  assert.match(contenidoUnidad, /Pendiente/);
  cancelar();
});

test('aplica la lección fresca de Q-17 y entrega el rol al detalle', async () => {
  const pantalla = await montarPantalla({ cargarContenido: async () => contenido });
  const vista = pantalla.abrir({ rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);

  const lista = nodos(pantalla.render(vista)).find((nodo) => nodo.type === 'FlatList');
  const unidad = lista.props.renderItem({ item: contenido.unidades[0] });
  nodos(unidad)
    .find((nodo) => nodo.type === 'Pressable')
    .props.onPress();

  const detalle = nodos(pantalla.render(vista)).find(
    (nodo) => nodo.type === 'LeccionDetalleScreen',
  );
  assert.equal(detalle.props.rol, 'ESTUDIANTE');

  detalle.props.onLeccionActualizada({ leccionId: 4, estado: 'ESTUDIADO' });
  detalle.props.onVolver();
  const listaActualizada = nodos(pantalla.render(vista)).find((nodo) => nodo.type === 'FlatList');
  const unidadActualizada = listaActualizada.props.renderItem({
    item: listaActualizada.props.data[0],
  });
  assert.match(textos(unidadActualizada), /Estudiada/);
  cancelar();
});

test('Q-17 puede inyectar la lección consultada al volver del cuestionario', async () => {
  const pantalla = await montarPantalla({ cargarContenido: async () => contenido });
  const vista = pantalla.abrir({
    rol: 'ESTUDIANTE',
    leccionActualizada: { id: 4, estadoEstudiante: 'ESTUDIADO' },
  });
  const cancelar = await cargar(pantalla, vista);

  const lista = nodos(pantalla.render(vista)).find((nodo) => nodo.type === 'FlatList');
  const unidad = lista.props.renderItem({ item: lista.props.data[0] });
  assert.match(textos(unidad), /Estudiada/);
  cancelar();
});
