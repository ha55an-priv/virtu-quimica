/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

// Render aislado del JSX real con primitivas nativas y suscripción React simuladas.
// No es una prueba visual ni una evaluación realizada contra la API real.
const dependencias = {
  react: { useSyncExternalStore: (_suscribir, obtenerEstado) => obtenerEstado() },
  'react/jsx-runtime': require('react/jsx-runtime'),
  'react-native': {
    ActivityIndicator: 'ActivityIndicator',
    Pressable: 'Pressable',
    Text: 'Text',
    View: 'View',
    StyleSheet: { create: (styles) => styles },
  },
  '../../../config/theme': { spacing: { sm: 8, md: 16 }, typography: { body: 16, title: 24 } },
  '../../../config/brandTheme': { brandColors: {}, brandRadius: { control: 12 } },
  '../../../shared/components/EducationLayout': {
    EducationCard: 'EducationCard',
    EducationHero: 'EducationHero',
    EducationScreen: 'EducationScreen',
  },
};
const filename = path.join(__dirname, '../screens/ResultadosCuestionarioScreen.jsx');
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
  require: (name) => {
    if (Object.hasOwn(dependencias, name)) return dependencias[name];
    throw new Error(`Importación no simulada: ${name}`);
  },
};
vm.runInNewContext(code, sandbox, { filename });
const { default: Pantalla, VistaResultadosCuestionario: Vista } = sandbox.exports;
const modulos = Promise.all([
  import('../services/resultadoCuestionario.js'),
  import('../services/flujoResultadosCuestionario.js'),
]);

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

function resultadoMock(cambios = {}) {
  return {
    intentoId: 3,
    aciertos: 5,
    totalPreguntas: 5,
    calificacion: 7,
    aprobado: true,
    retroalimentacion: [],
    ...cambios,
  };
}

test('sin flujo ni resultados: estado vacío y ningún puntaje inventado', () => {
  const tree = Pantalla({});
  assert.match(textos(tree), /No hay resultados disponibles/);
  assert.doesNotMatch(textos(tree), /0\/5|Aprobado|Reprobado/);
  assert.equal(boton(tree, 'Finalizar cuestionario'), undefined);
  assert.equal(boton(tree, 'Volver a la lección').props.disabled, true);
});

for (const [aciertos, aprobado] of [
  [3, false],
  [4, true],
  [5, true],
]) {
  test(`pantalla presenta ${aciertos}/5 y la aprobación oficial`, async () => {
    const [{ presentarResultadoCuestionario }] = await modulos;
    const tree = Vista({
      estado: {
        fase: 'resultado',
        finalizacionIniciada: true,
        resultado: presentarResultadoCuestionario(resultadoMock({ aciertos, aprobado })),
      },
      onVolver: () => {},
    });
    const contenido = textos(tree);
    assert.ok(contenido.includes(`${aciertos}/5`));
    assert.match(contenido, aprobado ? /Aprobado/ : /Reprobado/);
    assert.match(contenido, /calificación oficial/);
    assert.ok(contenido.split('\n').includes('7'));
    assert.equal(boton(tree, 'Finalizar cuestionario'), undefined);
    assert.equal(boton(tree, 'Volver a la lección').props.disabled, false);
  });
}

test('carga de finalización oculta acciones y anuncia actividad', () => {
  const tree = Vista({
    estado: { fase: 'finalizando', finalizacionIniciada: true, puedeConsultar: true },
    onConsultar: () => {},
    onFinalizar: () => {},
    onVolver: () => {},
  });
  assert.ok(nodos(tree).some((nodo) => nodo.type === 'ActivityIndicator'));
  assert.match(textos(tree), /Finalizando cuestionario\.\.\./);
  assert.doesNotMatch(textos(tree), /No hay resultados disponibles|Finaliza el intento/);
  assert.equal(boton(tree, 'Finalizar cuestionario'), undefined);
  assert.equal(boton(tree, 'Consultar resultado oficial'), undefined);
  assert.equal(boton(tree, 'Volver a la lección'), undefined);
});

test('la vista conserva la retroalimentación y advierte una aprobación contradictoria', async () => {
  const [{ presentarResultadoCuestionario }] = await modulos;
  const oficial = resultadoMock({
    aciertos: 3,
    aprobado: true,
    retroalimentacion: [
      {
        preguntaId: 1,
        enunciado: 'Pregunta mock',
        acerto: false,
        opcionCorrectaTexto: 'Respuesta mock',
        solucion: 'Solución mock',
      },
    ],
  });
  const tree = Vista({
    estado: { fase: 'resultado', resultado: presentarResultadoCuestionario(oficial) },
  });
  assert.match(textos(tree), /Aprobado/);
  assert.match(textos(tree), /no coincide con la regla 4\/5/);
  assert.match(textos(tree), /Respuesta correcta: Respuesta mock/);
  assert.match(textos(tree), /Solución mock/);
});

test('BUG-01: cierre explícito de intento vencido conserva protección frente a doble pulsación', async () => {
  const [, { crearFlujoResultadosCuestionario }] = await modulos;
  let envios = 0;
  const flujo = crearFlujoResultadosCuestionario({
    intentoId: 3,
    leccionId: 4,
    vencido: true,
    finalizar: async () => {
      envios++;
      return resultadoMock();
    },
  });
  const tree = Pantalla({ flujo });
  const finalizar = boton(tree, 'Finalizar cuestionario');
  assert.equal(finalizar.props.disabled, false);
  finalizar.props.onPress();
  finalizar.props.onPress();
  assert.equal(boton(Pantalla({ flujo }), 'Finalizar cuestionario').props.disabled, true);
  await flujo.finalizar();
  assert.equal(envios, 1);
  assert.equal(boton(Pantalla({ flujo }), 'Finalizar cuestionario'), undefined);
  assert.match(textos(Pantalla({ flujo })), /5\/5/);
});

test('error no ofrece un botón que vuelva a finalizar ni presenta puntos ficticios', async () => {
  const [, { crearFlujoResultadosCuestionario }] = await modulos;
  const flujo = crearFlujoResultadosCuestionario({
    intentoId: 3,
    leccionId: 4,
    finalizar: async () => {
      throw new Error('Mock sin conexión');
    },
  });
  await flujo.finalizar();
  const tree = Pantalla({ flujo });
  assert.match(textos(tree), /No se enviará otra finalización/);
  assert.doesNotMatch(textos(tree), /0\/5|Aprobado|Reprobado/);
  assert.equal(boton(tree, 'Finalizar cuestionario'), undefined);
});

test('el botón de regreso entrega la lección consultada antes de salir', async () => {
  const [, { crearFlujoResultadosCuestionario }] = await modulos;
  const leccion = { id: 4, estadoEstudiante: 'ESTUDIADO' };
  const flujo = crearFlujoResultadosCuestionario({
    intentoId: 3,
    leccionId: 4,
    resultadoInicial: resultadoMock(),
    consultarLeccion: async () => leccion,
  });
  let recibido;
  const onVolver = (actualizada) => {
    recibido = actualizada;
  };
  boton(Pantalla({ flujo, onVolver }), 'Volver a la lección').props.onPress();
  assert.equal(boton(Pantalla({ flujo, onVolver }), 'Volver a la lección').props.disabled, true);
  await flujo.volverALeccion(onVolver);
  assert.equal(recibido, leccion);
  assert.equal(flujo.obtenerEstado().fase, 'regresado');
});

test('error de refresco mantiene resultados y permite reintentar únicamente la consulta', async () => {
  const [{ presentarResultadoCuestionario }] = await modulos;
  const tree = Vista({
    estado: {
      fase: 'resultado',
      resultado: presentarResultadoCuestionario(resultadoMock()),
      finalizacionIniciada: true,
      errorRegreso: 'Mock de red',
      puedeConsultar: true,
    },
    onVolver: () => {},
  });
  assert.match(textos(tree), /5\/5/);
  assert.equal(boton(tree, 'Consultar resultado oficial'), undefined);
  assert.match(textos(tree), /No se pudo actualizar la lección/);
  assert.equal(boton(tree, 'Volver a la lección').props.disabled, false);
});
