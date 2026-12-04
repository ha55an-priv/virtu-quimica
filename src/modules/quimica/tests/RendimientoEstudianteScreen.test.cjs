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
    seleccionar(contexto, leccion = { id: 42, titulo: 'Enlaces químicos' }) {
      const selector = render(contexto);
      assert.equal(selector.type, 'UnidadesLeccionesScreen');
      selector.props.onSelectLeccion(leccion);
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

// Estructura de los reportes verificados en Postman. Identidades, textos y fechas anonimizados.
const fechaFixture = '2026-01-01T12:30:00Z';
const estudianteFixture = { id: 12, nombreCompleto: 'Estudiante de prueba' };
const detalleFixture = Array.from({ length: 5 }, (_, indice) => ({
  preguntaId: indice + 1,
  orden: indice + 1,
  enunciado: `Pregunta de prueba ${indice + 1}`,
  respuestaDadaTexto: 'Opción de prueba',
  respuestaCorrectaTexto: 'Respuesta de prueba',
  solucionExplicacion: indice === 0 ? '   ' : '',
}));

async function consultarFixture(datos) {
  const pantalla = montarPantalla(async () => datos);
  const contexto = pantalla.abrir('DOCENTE', { cursoId: 1, estudianteId: datos.estudiante.id });
  const consulta = pantalla.seleccionar(contexto, datos.leccion);
  pantalla.render(consulta);
  const cancelar = pantalla.iniciarEfecto();
  await ciclo();
  const elementos = nodos(pantalla.render(consulta));
  cancelar();
  return {
    elementos,
    textos: elementos
      .filter((nodo) => nodo.type === 'Text')
      .map((nodo) => [nodo.props.children].flat().join('')),
    volverAlSelector() {
      elementos.find((nodo) => nodo.props.title === 'Elegir otra lección').props.onPress();
      return pantalla.render(contexto);
    },
  };
}

for (const [leccionId, aprobado, notaVigente, aciertosTotales, estadoLeccion] of [
  [90001, true, 5.8, 4, 'ESTUDIADO'],
  [90002, false, 4.6, 3, 'PENDIENTE'],
]) {
  test(`reporte de lección ${leccionId}: conserva nota, aprobación, métricas y cinco preguntas`, async () => {
    const desaciertosTotales = 5 - aciertosTotales;
    const { textos, volverAlSelector } = await consultarFixture({
      estudiante: estudianteFixture,
      leccion: { id: leccionId, titulo: 'Lección de prueba' },
      tieneCuestionario: true,
      estadoLeccion,
      notaVigente,
      aprobado,
      aciertosTotales,
      desaciertosTotales,
      fechaEjecucion: fechaFixture,
      detallePreguntas: detalleFixture.map((pregunta, indice) => ({
        ...pregunta,
        acerto: indice < aciertosTotales,
      })),
    });
    assert.ok(textos.includes(aprobado ? 'Aprobado' : 'Reprobado'));
    assert.ok(textos.includes(String(notaVigente)));
    assert.equal(textos[textos.indexOf('Aciertos') + 1], String(aciertosTotales));
    assert.equal(textos[textos.indexOf('Desaciertos') + 1], String(desaciertosTotales));
    assert.ok(textos.includes(`Fecha de ejecución: ${new Date(fechaFixture).toLocaleString()}`));
    assert.equal(textos.filter((texto) => texto.startsWith('Pregunta de prueba')).length, 5);
    assert.ok(textos.every((texto) => texto.trim()));
    assert.equal(volverAlSelector().type, 'UnidadesLeccionesScreen');
  });
}

test('lección estudiada sin cuestionario muestra fecha oficial sin indicadores de evaluación', async () => {
  const { textos } = await consultarFixture({
    estudiante: estudianteFixture,
    leccion: { id: 4, titulo: 'Lección de prueba' },
    tieneCuestionario: false,
    estadoLeccion: 'ESTUDIADO',
    fechaCompletado: fechaFixture,
  });
  assert.ok(textos.includes('Progreso de la lección: Estudiada'));
  assert.ok(textos.includes(`Fecha de finalización: ${new Date(fechaFixture).toLocaleString()}`));
  assert.ok(
    !textos.some((texto) =>
      /Nota|Aprobado|Reprobado|Aciertos|Detalle|Fecha de ejecución/.test(texto),
    ),
  );
});

test('cero intentos muestra el mensaje del servidor y no se convierte en nota cero o reprobación', async () => {
  const mensaje = 'El estudiante aún no ha rendido este cuestionario';
  const { textos, elementos } = await consultarFixture({
    estudiante: { ...estudianteFixture, id: 13 },
    leccion: { id: 90001, titulo: 'Lección de prueba' },
    tieneCuestionario: true,
    estadoLeccion: 'PENDIENTE',
    intentosRealizados: 0,
    mensaje,
  });
  assert.ok(textos.includes('Progreso de la lección: Pendiente'));
  assert.equal(textos[textos.indexOf('Intentos realizados') + 1], '0');
  assert.ok(
    elementos.some(
      (nodo) =>
        nodo.props.title === 'Cuestionario sin intentos' && nodo.props.description === mensaje,
    ),
  );
  assert.ok(!textos.some((texto) => /Nota|Aprobado|Reprobado|Aciertos|Detalle/.test(texto)));
});
