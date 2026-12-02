/* global __dirname */
const assert = require('node:assert/strict');
const path = require('node:path');
const { mock, test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const { esIdAcademico } = require('../services/identificadorAcademico.js');
const { mensajeErrorContenido } = require('../services/contenidoMappers.js');
const filename = path.join(__dirname, '../screens/RendimientoEstudianteScreen.jsx');
const { code } = babel.transformFileSync(filename, {
  babelrc: false,
  configFile: false,
  plugins: [
    ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }],
    '@babel/plugin-transform-modules-commonjs',
  ],
});

function montarPantalla(obtenerRendimiento) {
  let estados = [];
  let indice;
  let efecto;
  const dependencias = {
    react: {
      useEffect: (callback) => {
        efecto = callback;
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
      Text: 'Text',
      View: 'View',
      StyleSheet: { create: (styles) => styles },
    },
    '../../../config/brandTheme': { brandColors: {}, brandRadius: {} },
    '../../../config/theme': { spacing: {}, typography: {} },
    '../../../shared/components/EducationLayout': Object.fromEntries(
      [
        'EducationAction',
        'EducationCard',
        'EducationHero',
        'EducationMessage',
        'EducationScreen',
      ].map((nombre) => [nombre, nombre]),
    ),
    '../../../shared/services/authService': { ROLES: { docente: 'DOCENTE' } },
    '../components/ChemistryIcon': 'ChemistryIcon',
    '../services/contenidoMappers': { mensajeErrorContenido },
    '../services/identificadorAcademico': { esIdAcademico },
    '../services/rendimientoEstudianteService': { obtenerRendimiento },
    './UnidadesLeccionesScreen': 'UnidadesLeccionesScreen',
  };
  const sandbox = { exports: {}, AbortController, require: (name) => dependencias[name] };
  vm.runInNewContext(code, sandbox, { filename });

  function render(elemento) {
    indice = 0;
    return elemento.type(elemento.props);
  }

  return {
    abrir(rol, params) {
      return sandbox.exports.default({ rol, route: { params } });
    },
    seleccionar(contexto) {
      const selector = render(contexto);
      assert.equal(selector.type, 'UnidadesLeccionesScreen');
      selector.props.onSelectLeccion({ id: 42, titulo: 'Enlaces químicos' });
      const consulta = render(contexto);
      estados = [];
      return consulta;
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

const parametros = { cursoId: 2, estudianteId: 9 };
const ciclo = () => new Promise((resolve) => setImmediate(resolve));

test('rechaza roles ajenos y parámetros incompletos antes de habilitar el selector', () => {
  const obtener = mock.fn();
  const pantalla = montarPantalla(obtener);
  for (const rol of ['ESTUDIANTE', undefined]) {
    assert.equal(
      pantalla.abrir(rol, parametros).props.children.props.title,
      'Acceso no autorizado',
    );
  }
  for (const params of [undefined, { cursoId: 2 }, { ...parametros, cursoId: 0 }]) {
    assert.equal(
      pantalla.abrir('DOCENTE', params).props.children.props.title,
      'Faltan datos de la consulta',
    );
  }
  assert.equal(obtener.mock.callCount(), 0);
});

test('muestra carga, permite reintentar red y presenta solo las métricas recibidas', async () => {
  let sinConexion = true;
  const obtener = mock.fn(async () => {
    if (sinConexion) throw Object.assign(new Error('Sin conexión'), { code: 'ERR_NETWORK' });
    return { notaVigente: 0, aprobado: false, estadoLeccion: 'ESTUDIADO' };
  });
  const pantalla = montarPantalla(obtener);
  const consulta = pantalla.seleccionar(pantalla.abrir('DOCENTE', parametros));
  assert.ok(nodos(pantalla.render(consulta)).some((nodo) => nodo.type === 'ActivityIndicator'));
  const cancelar = pantalla.iniciarEfecto();
  await ciclo();
  const fallo = nodos(pantalla.render(consulta));
  assert.ok(
    fallo.some((nodo) => nodo.props.description === 'No se pudo conectar con el servidor.'),
  );
  sinConexion = false;
  fallo.find((nodo) => nodo.props.title === 'Reintentar').props.onPress();
  cancelar();
  pantalla.render(consulta);
  const cancelarSegundo = pantalla.iniciarEfecto();
  await ciclo();
  const reporte = nodos(pantalla.render(consulta));
  const valores = reporte.filter((nodo) => nodo.type === 'Text').map((nodo) => nodo.props.children);
  assert.ok(valores.includes(0));
  assert.ok(valores.includes('Reprobado'));
  assert.ok(!valores.includes('Aciertos'));
  assert.deepEqual(
    reporte.filter((nodo) => nodo.type === 'EducationAction').map((nodo) => nodo.props.title),
    ['Elegir otra lección'],
  );
  assert.ok(!reporte.some((nodo) => nodo.type === 'TextInput'));
  assert.equal(obtener.mock.callCount(), 2);
  assert.equal(obtener.mock.calls[0].arguments[0], 9);
  assert.equal(obtener.mock.calls[0].arguments[1], 42);
  assert.equal(obtener.mock.calls[0].arguments[2].signal.aborted, true);
  cancelarSegundo();
});

test('distingue reporte vacío de un 403 sin ofrecer reintentar el acceso denegado', async () => {
  for (const status of [null, 403]) {
    const pantalla = montarPantalla(async () => {
      if (status) throw { response: { status } };
      return null;
    });
    const consulta = pantalla.seleccionar(pantalla.abrir('DOCENTE', parametros));
    pantalla.render(consulta);
    const cancelar = pantalla.iniciarEfecto();
    await ciclo();
    const elementos = nodos(pantalla.render(consulta));
    const titulo = status ? 'Acceso no autorizado' : 'Sin información de rendimiento';
    assert.ok(elementos.some((nodo) => nodo.props.title === titulo));
    assert.ok(!elementos.some((nodo) => nodo.props.title === 'Reintentar'));
    cancelar();
  }
});

test('muestra la aprobación y el detalle oficial sin inferir una nota o un total de intentos', async () => {
  const pantalla = montarPantalla(async () => ({
    aprobado: true,
    desaciertosTotales: 0,
    detallePreguntas: [
      {
        preguntaId: 1,
        enunciado: 'Identifica el enlace.',
        acerto: true,
        respuestaDadaTexto: 'Iónico',
        respuestaCorrectaTexto: 'Iónico',
      },
    ],
  }));
  const consulta = pantalla.seleccionar(pantalla.abrir('DOCENTE', parametros));
  pantalla.render(consulta);
  const cancelar = pantalla.iniciarEfecto();
  await ciclo();
  const textos = nodos(pantalla.render(consulta))
    .filter((nodo) => nodo.type === 'Text')
    .map((nodo) => [nodo.props.children].flat().join(''));
  assert.ok(textos.includes('Aprobado'));
  assert.ok(textos.includes('Desaciertos'));
  assert.ok(textos.includes('Respuesta del estudiante: Iónico'));
  assert.ok(textos.includes('Respuesta correcta: Iónico'));
  assert.ok(!textos.some((texto) => /Nota|intentos|Progreso/.test(texto)));
  cancelar();
});
