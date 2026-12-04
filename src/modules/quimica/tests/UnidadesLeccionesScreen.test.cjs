/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

// Render aislado del listado real. La navegación al detalle se simula como un nodo.
const progreso = import('../services/progresoLeccion.js');
const progresoGlobal = import('../services/progresoEstudiante.js');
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

const progresoValido = {
  totalLecciones: 6,
  totalEstudiadas: 2,
  porcentajeGlobal: 33.3,
  leccionesEstudiadasIds: [1, 2],
};

async function montarPantalla({ cargarContenido, cargarProgreso = async () => progresoValido }) {
  const modulos = await progreso;
  const modulosGlobal = await progresoGlobal;
  let estados = [];
  let indice;
  let efectos = [];
  const dependencias = {
    react: {
      useEffect: (callback) => {
        efectos.push(callback);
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
    '../components/ResumenProgresoGlobal': (props) => {
      if (!props.progreso) return null;
      const porcentaje = modulosGlobal.formatearPorcentajeGlobal(props.progreso.porcentajeGlobal);
      const detalle = modulosGlobal.textoProgresoGlobal(props.progreso);
      return require('react').createElement('Text', null, `Progreso ${porcentaje}% · ${detalle}`);
    },
    '../services/contenidoMappers': { mensajeErrorContenido: () => 'Error de contenido' },
    '../services/contenidosService': { obtenerContenidoQuimica: cargarContenido },
    '../services/progresoEstudiante': modulosGlobal,
    '../services/progresoEstudianteService': { consultarProgresoGlobal: cargarProgreso },
    '../services/progresoLeccion': modulos,
    './LeccionDetalleScreen': 'LeccionDetalleScreen',
  };
  const sandbox = { exports: {}, AbortController, require: (name) => dependencias[name] };
  vm.runInNewContext(code, sandbox, { filename });

  function render(elemento) {
    indice = 0;
    efectos = [];
    return elemento.type(elemento.props);
  }

  return {
    abrir(props = {}) {
      return { type: sandbox.exports.default, props };
    },
    render,
    iniciarEfecto: (seleccionar = (callbacks) => callbacks) => {
      const limpiezas = seleccionar(efectos)
        .map((callback) => callback())
        .filter((valor) => typeof valor === 'function');
      return () => limpiezas.forEach((limpieza) => limpieza());
    },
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

const contenidoEstudiado = {
  ...contenido,
  unidades: [
    {
      ...contenido.unidades[0],
      estadoUnidad: 'ESTUDIADO',
      lecciones: [{ ...contenido.unidades[0].lecciones[0], estado: 'ESTUDIADO' }],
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
  let consultas = 0;
  const pantalla = await montarPantalla({
    cargarContenido: async () => {
      consultas++;
      return consultas === 1 ? contenido : contenidoEstudiado;
    },
  });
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
  pantalla.render(vista);
  const cancelarRefresco = pantalla.iniciarEfecto();
  await ciclo();
  const listaActualizada = nodos(pantalla.render(vista)).find((nodo) => nodo.type === 'FlatList');
  const unidadActualizada = listaActualizada.props.renderItem({
    item: listaActualizada.props.data[0],
  });
  assert.match(textos(unidadActualizada), /Unidad estudiada/);
  assert.match(textos(unidadActualizada), /Estudiada/);
  cancelarRefresco();
  cancelar();
});

test('BUG-04: consulta el árbol actualizado y muestra el estadoUnidad oficial al volver de Q-17', async () => {
  let consultas = 0;
  const pantalla = await montarPantalla({
    cargarContenido: async () => {
      consultas++;
      return consultas === 1 ? contenido : contenidoEstudiado;
    },
  });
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
  detalle.props.onLeccionActualizada({ leccionId: 4, estado: 'ESTUDIADO' });
  detalle.props.onVolver();

  assert.ok(nodos(pantalla.render(vista)).some((nodo) => nodo.type === 'ActivityIndicator'));
  const cancelarRefresco = pantalla.iniciarEfecto();
  await ciclo();

  const listaActualizada = nodos(pantalla.render(vista)).find((nodo) => nodo.type === 'FlatList');
  const unidadActualizada = listaActualizada.props.renderItem({
    item: listaActualizada.props.data[0],
  });
  assert.equal(consultas, 2);
  assert.match(textos(unidadActualizada), /Unidad estudiada/);
  assert.match(textos(unidadActualizada), /Estudiada/);
  cancelarRefresco();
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

test('muestra el progreso global oficial que calculó el servidor', async () => {
  const pantalla = await montarPantalla({ cargarContenido: async () => contenido });
  const vista = pantalla.abrir({ rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);

  const arbol = textos(pantalla.render(vista));
  assert.match(arbol, /33\.3%/);
  assert.match(arbol, /2 de 6 lecciones estudiadas/);
  cancelar();
});

test('un docente no consulta el progreso global del estudiante', async () => {
  let llamadas = 0;
  const pantalla = await montarPantalla({
    cargarContenido: async () => contenido,
    cargarProgreso: async () => {
      llamadas++;
      return progresoValido;
    },
  });
  const vista = pantalla.abrir({ rol: 'DOCENTE' });
  const cancelar = await cargar(pantalla, vista);

  assert.equal(llamadas, 0);
  assert.doesNotMatch(textos(pantalla.render(vista)), /Tu progreso global/);
  cancelar();
});

test('reintenta el progreso global tras un error sin recargar las unidades', async () => {
  let lecturasContenido = 0;
  let lecturasProgreso = 0;
  const pantalla = await montarPantalla({
    cargarContenido: async () => {
      lecturasContenido++;
      return contenido;
    },
    cargarProgreso: async () => {
      if (++lecturasProgreso === 1) throw Object.assign(new Error('red'), { code: 'ERR_NETWORK' });
      return progresoValido;
    },
  });
  const vista = pantalla.abrir({ rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);
  const conError = pantalla.render(vista);
  assert.match(textos(conError), /No se pudo conectar con el servidor/);
  assert.match(textos(conError), /Reintentar progreso/);
  assert.ok(nodos(conError).some((nodo) => nodo.type === 'FlatList'));

  nodos(conError)
    .find((nodo) => nodo.props?.accessibilityLabel === 'Reintentar carga del progreso global')
    .props.onPress();
  cancelar();
  assert.doesNotMatch(textos(pantalla.render(vista)), /Reintentar progreso/);
  const cancelarReintento = pantalla.iniciarEfecto(([, efectoProgreso]) => [efectoProgreso]);
  await ciclo();

  assert.match(textos(pantalla.render(vista)), /33\.3%/);
  assert.equal(lecturasProgreso, 2);
  assert.equal(lecturasContenido, 1);
  cancelarReintento();
});
