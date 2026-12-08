/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const babel = require('@babel/core');

// Ejecuta los componentes reales de Q-16 y Q-17 con JSX transformado.
// HTTP, suscripción React y primitivas nativas se simulan: no es una prueba en dispositivo.
const modulos = Promise.all([
  import('../services/secuenciaCuestionario.js'),
  import('../services/flujoCuestionarioSecuencial.js'),
  import('../services/cuestionarioConResultados.js'),
  import('../__tests__/fixtures/cuestionarioSecuencial.mjs'),
  import('../services/tiempoIntento.js'),
]);

function cargarPantalla(secuencia, tiempo, efectos = []) {
  const cache = new Map();
  const dependencias = {
    react: {
      useSyncExternalStore: (_suscribir, snapshot) => snapshot(),
      useEffect: (efecto) => efectos.push(efecto),
    },
    'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': {
      Text: 'Text',
      View: 'View',
      Pressable: 'Pressable',
      ActivityIndicator: 'ActivityIndicator',
      AppState: {
        addEventListener: () => ({ remove: () => {} }),
      },
      StyleSheet: { create: (styles) => styles },
    },
    '../../../config/theme': { spacing: { sm: 8, md: 16 }, typography: { body: 16, title: 24 } },
    '../../../config/brandTheme': {
      brandColors: { primary: '#123B6D', errorText: '#942D38' },
      brandRadius: { control: 12 },
    },
    '../../../shared/components/EducationLayout': {
      EducationCard: 'EducationCard',
      EducationScreen,
      EducationHero: 'EducationHero',
    },
    '../services/secuenciaCuestionario': secuencia,
    '../services/secuenciaCuestionario.js': secuencia,
    '../services/tiempoIntento': tiempo,
    '../services/tiempoIntento.js': tiempo,
  };
  function cargar(filename) {
    if (cache.has(filename)) return cache.get(filename);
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
      setInterval,
      clearInterval,
      require: (name) => {
        if (Object.hasOwn(dependencias, name)) return dependencias[name];
        if (name.startsWith('.')) {
          const base = path.resolve(path.dirname(filename), name);
          const candidato = fs.existsSync(base)
            ? base
            : fs.existsSync(base + '.jsx')
              ? base + '.jsx'
              : base + '.js';
          return cargar(candidato);
        }
        throw new Error(`Dependencia no simulada: ${name}`);
      },
    };
    vm.runInNewContext(code, sandbox, { filename });
    cache.set(filename, sandbox.exports);
    return sandbox.exports;
  }
  return cargar(path.join(__dirname, '../screens/CuestionarioSecuencialScreen.jsx')).default;
}

function EducationScreen({ fixedHeader, children }) {
  return { type: 'EducationScreen', props: { children: [fixedHeader, children] } };
}

function nodos(elemento) {
  if (Array.isArray(elemento)) return elemento.flatMap(nodos);
  if (!elemento || typeof elemento !== 'object') return [];
  if (typeof elemento.type === 'function') return nodos(elemento.type(elemento.props));
  return [elemento, ...nodos(elemento.props?.children)];
}
function textos(tree) {
  return nodos(tree)
    .filter((n) => n.type === 'Text')
    .map((n) => [n.props.children].flat().join(''))
    .join('\n');
}
function radios(tree) {
  return nodos(tree).filter((n) => n.type === 'Pressable' && n.props.accessibilityRole === 'radio');
}
function boton(tree, label) {
  return nodos(tree).find((n) => n.type === 'Pressable' && n.props.accessibilityLabel === label);
}

async function preparar({ respuesta, integrado = false, cambiosIntento, ...servicios } = {}) {
  const [
    secuencia,
    { crearFlujoCuestionarioSecuencial },
    { crearCuestionarioConResultados },
    fixtures,
    tiempo,
  ] = await modulos;
  const intento = fixtures.crearIntentoMock();
  cambiosIntento?.(intento);
  const responder =
    respuesta ??
    (async (_id, body) =>
      fixtures.crearConfirmacionMock(
        intento,
        intento.data.preguntas.findIndex((p) => p.id === body.preguntaId),
      ));
  const flujo = (integrado ? crearCuestionarioConResultados : crearFlujoCuestionarioSecuencial)({
    intento,
    responder,
    ...servicios,
  });
  const Pantalla = cargarPantalla(secuencia, tiempo);
  return { flujo, Pantalla, intento, render: (props = {}) => Pantalla({ flujo, ...props }) };
}

test('sin intento no muestra preguntas ni habilita envíos ficticios', async () => {
  const [secuencia, , , , tiempo] = await modulos;
  const Pantalla = cargarPantalla(secuencia, tiempo);
  const tree = Pantalla({});
  assert.match(textos(tree), /No hay un intento/);
  assert.equal(radios(tree).length, 0);
  assert.equal(boton(tree, 'Enviar respuesta'), undefined);
});

test('primera pregunta visible, cuatro alternativas y progreso de cero confirmadas', async () => {
  const { render } = await preparar();
  const tree = render();
  assert.match(textos(tree), /Pregunta 1 de 5/);
  assert.match(textos(tree), /Pregunta simulada 1/);
  assert.doesNotMatch(textos(tree), /Pregunta simulada 2/);
  assert.equal(radios(tree).length, 4);
  assert.equal(
    nodos(tree).find((n) => n.props?.accessibilityRole === 'progressbar').props.accessibilityValue
      .now,
    0,
  );
  assert.equal(boton(tree, 'Enviar respuesta').props.disabled, true);
  assert.equal(boton(tree, 'Siguiente'), undefined);
});

test('selección real del handler visual habilita Enviar y marca la alternativa elegida', async () => {
  const { render, flujo } = await preparar();
  radios(render())[2].props.onPress();
  assert.equal(flujo.obtenerEstado().seleccionId, 102);
  assert.equal(radios(render())[2].props.accessibilityState.checked, true);
  assert.equal(boton(render(), 'Enviar respuesta').props.disabled, false);
});

test('no revela soluciones ni indicadores de corrección antes del envío', async () => {
  const { render } = await preparar({
    cambiosIntento: (p) => {
      p.data.preguntas[0].solucion = 'Solución anticipada secreta de prueba';
      p.data.preguntas[0].opciones[0].esCorrecta = true;
    },
  });
  assert.doesNotMatch(
    textos(render()),
    /Solución anticipada|Opción correcta:|Respuesta correcta|Respuesta incorrecta/,
  );
});

test('envío pendiente bloquea alternativas, muestra carga y no habilita Siguiente', async () => {
  let resolver;
  const espera = new Promise((resolve) => {
    resolver = resolve;
  });
  const { render, flujo, intento } = await preparar({ respuesta: () => espera });
  radios(render())[0].props.onPress();
  const enviar = boton(render(), 'Enviar respuesta');
  enviar.props.onPress();
  enviar.props.onPress();
  assert.ok(radios(render()).every((r) => r.props.disabled));
  assert.equal(boton(render(), 'Enviar respuesta').props.disabled, true);
  assert.ok(nodos(render()).some((n) => n.type === 'ActivityIndicator'));
  assert.equal(boton(render(), 'Siguiente'), undefined);
  const [, , , fixtures] = await modulos;
  resolver(fixtures.crearConfirmacionMock(intento, 0));
  await flujo.enviar();
});

test('confirmación muestra retroalimentación real y mantiene selección bloqueada', async () => {
  const { render, flujo } = await preparar();
  radios(render())[0].props.onPress();
  boton(render(), 'Enviar respuesta').props.onPress();
  await flujo.enviar();
  assert.match(textos(render()), /Respuesta incorrecta/);
  assert.match(textos(render()), /Explicación simulada del servidor/);
  assert.match(textos(render()), /Opción correcta: Alternativa simulada 1-2/);
  assert.ok(radios(render()).every((r) => r.props.disabled));
  assert.equal(boton(render(), 'Enviar respuesta'), undefined);
  assert.ok(boton(render(), 'Siguiente'));
});

test('doble Siguiente no salta preguntas y el feedback previo desaparece', async () => {
  const { render, flujo } = await preparar();
  radios(render())[0].props.onPress();
  await flujo.enviar();
  const siguiente = boton(render(), 'Siguiente');
  siguiente.props.onPress();
  siguiente.props.onPress();
  assert.match(textos(render()), /Pregunta 2 de 5/);
  assert.match(textos(render()), /Pregunta simulada 2/);
  assert.doesNotMatch(textos(render()), /Explicación simulada|Pregunta simulada 1/);
  assert.equal(radios(render()).length, 4);
  assert.equal(boton(render(), 'Enviar respuesta').props.disabled, true);
});

test('fallo de red no muestra confirmación ni ofrece reenvío o avance', async () => {
  const { render, flujo } = await preparar({
    respuesta: async () => {
      throw new Error('Mock red');
    },
  });
  radios(render())[0].props.onPress();
  await flujo.enviar();
  assert.match(textos(render()), /No se pudo verificar el envío/);
  assert.doesNotMatch(textos(render()), /Respuesta correcta|Respuesta incorrecta/);
  assert.equal(boton(render(), 'Siguiente'), undefined);
  assert.equal(boton(render(), 'Enviar respuesta'), undefined);
  assert.ok(radios(render()).every((r) => r.props.disabled));
});

for (const [aciertos, aprobado] of [
  [4, true],
  [3, false],
]) {
  test(`cinco respuestas muestran carga y resultado oficial ${aciertos}/5 sin cierre manual`, async () => {
    let cierres = 0,
      resolver;
    const pendiente = new Promise((resolve) => {
      resolver = resolve;
    });
    const fresco = { id: 27, estadoEstudiante: aprobado ? 'ESTUDIADO' : 'PENDIENTE' };
    const { render, flujo } = await preparar({
      integrado: true,
      finalizar: (id) => {
        cierres++;
        assert.equal(id, 91);
        return pendiente;
      },
      consultarLeccion: async () => fresco,
    });
    for (let i = 0; i < 5; i++) {
      const pregunta = render();
      assert.ok(textos(pregunta).includes(`Pregunta ${i + 1} de 5`));
      assert.equal(radios(pregunta).length, 4);
      radios(pregunta)[0].props.onPress();
      boton(render(), 'Enviar respuesta').props.onPress();
      await flujo.enviar();
      assert.match(textos(render()), /Explicación simulada del servidor/);
      assert.equal(boton(render(), 'Ver resultados') !== undefined, i === 4);
      assert.equal(cierres, 0);
      const avanzar = boton(render(), i === 4 ? 'Ver resultados' : 'Siguiente');
      avanzar.props.onPress();
      avanzar.props.onPress();
    }
    const onVolver = (leccion) => {
      recibido = leccion;
    };
    let recibido;
    const carga = render({ onVolver });
    assert.equal(radios(carga).length, 0);
    assert.equal(boton(carga, 'Finalizar cuestionario'), undefined);
    assert.match(textos(carga), /Finalizando cuestionario\.\.\./);
    assert.doesNotMatch(textos(carga), /No hay resultados disponibles|Finaliza el intento/);
    assert.ok(nodos(carga).some((nodo) => nodo.type === 'ActivityIndicator'));
    assert.equal(boton(carga, 'Volver a la lección').props.disabled, true);
    const q17 = flujo.obtenerFlujoResultados();
    textos(render());
    textos(render());
    assert.equal(flujo.obtenerFlujoResultados(), q17);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(cierres, 1);
    resolver({
      intentoId: 91,
      aciertos,
      totalPreguntas: 5,
      calificacion: 6.2,
      aprobado,
      retroalimentacion: [
        {
          preguntaId: 51,
          enunciado: 'Detalle oficial de prueba',
          acerto: false,
          opcionCorrectaTexto: 'Alternativa oficial de prueba',
          solucion: 'Explicación oficial de prueba',
        },
      ],
    });
    await new Promise((resolve) => setImmediate(resolve));
    const resultado = render({ onVolver });
    assert.match(textos(resultado), new RegExp(`${aciertos}/5`));
    assert.match(textos(resultado), aprobado ? /Aprobado/ : /Reprobado/);
    assert.match(textos(resultado), /6\.2/);
    assert.match(textos(resultado), /Respuesta correcta: Alternativa oficial de prueba/);
    assert.match(textos(resultado), /Explicación oficial de prueba/);
    assert.doesNotMatch(textos(resultado), /No hay resultados disponibles|Finaliza el intento/);
    assert.equal(boton(resultado, 'Finalizar cuestionario'), undefined);
    boton(resultado, 'Volver a la lección').props.onPress();
    await q17.volverALeccion(onVolver);
    assert.equal(recibido, fresco);
    assert.equal(cierres, 1);
  });
}

test('finalización automática incierta conserva consulta y salida sin ofrecer otro POST', async () => {
  let cierres = 0,
    consultas = 0,
    salidas = 0;
  const { render, flujo } = await preparar({
    integrado: true,
    cuestionarioId: 8,
    finalizar: async () => {
      cierres++;
      throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' });
    },
    consultarHistorial: async () => {
      consultas++;
      return null;
    },
  });
  for (let i = 0; i < 5; i++) {
    radios(render())[0].props.onPress();
    await flujo.enviar();
    boton(render(), i === 4 ? 'Ver resultados' : 'Siguiente').props.onPress();
  }
  await new Promise((resolve) => setImmediate(resolve));
  const props = { onSalir: () => salidas++ };
  const tree = render(props);
  assert.match(textos(tree), /No se enviará otra finalización/);
  assert.doesNotMatch(textos(tree), /0\/5|Aprobado|Reprobado/);
  assert.equal(boton(tree, 'Finalizar cuestionario'), undefined);
  boton(tree, 'Consultar resultado oficial').props.onPress();
  await flujo.obtenerFlujoResultados().consultarResultadoOficial();
  assert.match(textos(render(props)), /no confirma su estado remoto/);
  boton(render(props), 'Salir del cuestionario').props.onPress();
  assert.equal(cierres, 1);
  assert.equal(consultas, 1);
  assert.equal(salidas, 1);
});

test('si no llega corrección muestra confirmación sin inventar correcto o incorrecto', async () => {
  const [, , , fixtures] = await modulos;
  const intento = fixtures.crearIntentoMock();
  const { render, flujo } = await preparar({
    respuesta: async () =>
      fixtures.crearConfirmacionMock(intento, 0, {
        esCorrecta: undefined,
        opcionCorrectaId: undefined,
        explicacion: undefined,
      }),
  });
  radios(render())[0].props.onPress();
  await flujo.enviar();
  assert.match(textos(render()), /Respuesta confirmada/);
  assert.doesNotMatch(textos(render()), /Respuesta correcta|Respuesta incorrecta|Opción correcta:/);
});

test('contrato incompleto presenta error y no fabrica preguntas faltantes', async () => {
  const { render } = await preparar({
    cambiosIntento: (p) => {
      p.data.preguntas.pop();
    },
  });
  assert.match(textos(render()), /no contiene las cinco preguntas/);
  assert.equal(radios(render()).length, 0);
  assert.equal(boton(render(), 'Enviar respuesta'), undefined);
});

test('BUG-01: vencimiento bloquea alternativas y handlers obsoletos, y permite salir sin red', async () => {
  let reloj = 0,
    envios = 0,
    salidas = 0;
  const { render, flujo } = await preparar({
    integrado: true,
    ahora: () => reloj,
    respuesta: async () => {
      envios++;
    },
  });
  const pantallaInicial = render();
  const seleccionarViejo = radios(pantallaInicial)[0].props.onPress;
  reloj = 300_000;
  flujo.verificarTiempo();
  const tree = render({ onSalir: () => salidas++ });
  assert.match(textos(tree), /El tiempo del cuestionario ha terminado/);
  assert.ok(
    radios(tree).every((radio) => radio.props.disabled && radio.props.accessibilityState.disabled),
  );
  assert.equal(boton(tree, 'Enviar respuesta'), undefined);
  assert.equal(boton(tree, 'Siguiente'), undefined);
  seleccionarViejo();
  await flujo.enviar();
  assert.equal(flujo.obtenerEstado().seleccionId, null);
  boton(tree, 'Salir del cuestionario').props.onPress();
  assert.equal(salidas, 1);
  assert.equal(envios, 0);
});

test('BUG-01: recuperación visual reutiliza Q-17, consulta historial y no vuelve a finalizar', async () => {
  let reloj = 0,
    cierres = 0,
    consultas = 0;
  const { render, flujo } = await preparar({
    integrado: true,
    ahora: () => reloj,
    cuestionarioId: 8,
    finalizar: async () => {
      cierres++;
    },
    consultarHistorial: async () => {
      consultas++;
      return { intentoId: 91, totalPreguntas: 5, aciertos: 3, calificacion: 4.6, aprobado: false };
    },
  });
  reloj = 300_000;
  flujo.verificarTiempo();
  boton(render(), 'Ver estado o resultados').props.onPress();
  const tree = render({ onSalir() {} });
  assert.ok(boton(tree, 'Finalizar cuestionario'));
  assert.ok(boton(tree, 'Consultar resultado oficial'));
  assert.ok(boton(tree, 'Salir del cuestionario'));
  boton(tree, 'Consultar resultado oficial').props.onPress();
  assert.equal(boton(render(), 'Finalizar cuestionario').props.disabled, true);
  await flujo.obtenerFlujoResultados().consultarResultadoOficial();
  assert.match(textos(render()), /3\/5/);
  assert.equal(boton(render(), 'Finalizar cuestionario'), undefined);
  assert.equal(cierres, 0);
  assert.equal(consultas, 1);
});

test('BUG-01: envío en curso al vencer mantiene salida disponible y bloquea recuperación hasta resolverse', async () => {
  let reloj = 0,
    resolver;
  const pendiente = new Promise((resolve) => {
    resolver = resolve;
  });
  const { render, flujo, intento } = await preparar({
    integrado: true,
    ahora: () => reloj,
    respuesta: () => pendiente,
  });
  radios(render())[0].props.onPress();
  const envio = flujo.enviar();
  await Promise.resolve();
  reloj = 300_000;
  flujo.verificarTiempo();
  const tree = render({ onSalir() {} });
  assert.equal(boton(tree, 'Ver estado o resultados').props.disabled, true);
  assert.ok(boton(tree, 'Salir del cuestionario'));
  assert.match(textos(tree), /envío pendiente/);
  const [, , , fixtures] = await modulos;
  resolver(fixtures.crearConfirmacionMock(intento, 0));
  await envio;
  assert.equal(boton(render(), 'Ver estado o resultados').props.disabled, false);
  assert.equal(flujo.obtenerEstado().fase, 'vencido');
});

test('BUG-02: salida controlada en estado incierto no reenvía ni finaliza', async () => {
  let envios = 0,
    salidas = 0;
  const { render, flujo } = await preparar({
    respuesta: async () => {
      envios++;
      throw new Error('red');
    },
  });
  radios(render())[0].props.onPress();
  await flujo.enviar();
  boton(render({ onSalir: () => salidas++ }), 'Salir del cuestionario').props.onPress();
  assert.equal(salidas, 1);
  assert.equal(envios, 1);
  assert.equal(flujo.obtenerEstado().fase, 'incierto');
});

test('BUG-01: la pantalla registra y libera el efecto del vigilante con su flujo estable', async () => {
  const [secuencia, , , , tiempo] = await modulos;
  let vigilado,
    limpiezas = 0;
  const efectos = [];
  const { flujo } = await preparar();
  const Pantalla = cargarPantalla(
    secuencia,
    {
      vigilarTiempoIntento: (valor) => {
        vigilado = valor;
        return () => limpiezas++;
      },
    },
    efectos,
  );
  nodos(Pantalla({ flujo }));
  assert.equal(efectos.length, 1);
  const limpiar = efectos[0]();
  assert.equal(vigilado, flujo);
  limpiar();
  assert.equal(limpiezas, 1);
  assert.equal(typeof tiempo.vigilarTiempoIntento, 'function');
});
test('el contador muestra la duración recibida, conserva el plazo y se sincroniza al volver', async () => {
  const [secuencia, , , , tiempo] = await modulos;
  const inicio = 10_000;
  let ahora = inicio;
  const { flujo } = await preparar({
    ahora: () => ahora,
    referenciaLocalMs: inicio,
    cambiosIntento: ({ data }) => {
      data.tiempoLimiteSegundos = 65;
    },
  });
  const efectos = [];
  let tick;
  let cambiarAppState;
  let intervalos = 0;
  let intervalosCancelados = 0;
  let listenersEliminados = 0;
  const Pantalla = cargarPantalla(
    secuencia,
    {
      vigilarTiempoIntento: (flujoVigilado) =>
        tiempo.vigilarTiempoIntento(
          flujoVigilado,
          {
            addEventListener: (evento, callback) => {
              assert.equal(evento, 'change');
              cambiarAppState = callback;
              return { remove: () => listenersEliminados++ };
            },
          },
          {
            programar: (callback, ms) => {
              assert.equal(ms, 1000);
              tick = callback;
              return ++intervalos;
            },
            cancelar: (intervalo) => {
              assert.equal(intervalo, 1);
              intervalosCancelados++;
            },
          },
        ),
    },
    efectos,
  );
  const render = () => Pantalla({ flujo });
  function verificarIndicador(valor, color) {
    const indicador = nodos(render()).find(
      (nodo) => nodo.props?.accessibilityLabel === 'Tiempo restante: ' + valor,
    );
    assert.ok(indicador, 'Debe mostrarse el tiempo ' + valor);
    const texto = nodos(indicador).find((nodo) => nodo.props?.children === valor);
    assert.match(textos(indicador), /Tiempo restante/);
    assert.equal(texto.props.children, valor);
    assert.equal(texto.props.style[1].color, color);
  }

  const pantalla = render();
  const vista = pantalla.type(pantalla.props);
  const layout = vista.type(vista.props);
  assert.match(
    textos(layout.props.fixedHeader),
    /Pregunta 1 de 5[\s\S]*Tiempo restante[\s\S]*01:05/,
  );
  assert.doesNotMatch(textos(layout.props.children), /01:05/);
  assert.equal(efectos.length, 1);
  const limpiar = efectos[0]();
  try {
    verificarIndicador('01:05', '#123B6D');
    const instanteInicial = flujo.obtenerEstado();
    ahora += 500;
    tick();
    assert.equal(flujo.obtenerEstado(), instanteInicial);
    ahora += 500;
    tick();
    verificarIndicador('01:04', '#123B6D');

    radios(render())[0].props.onPress();
    await flujo.enviar();
    boton(render(), 'Siguiente').props.onPress();
    assert.match(textos(render()), /Pregunta 2 de 5/);
    verificarIndicador('01:04', '#123B6D');

    cambiarAppState('background');
    ahora = inicio + 5_000;
    cambiarAppState('active');
    verificarIndicador('01:00', '#9A4700');
    ahora = inicio + 34_000;
    tick();
    verificarIndicador('00:31', '#9A4700');
    ahora += 1000;
    tick();
    verificarIndicador('00:30', '#942D38');

    ahora = inicio + 65_000;
    tick();
    verificarIndicador('00:00', '#942D38');
    assert.equal(flujo.obtenerEstado().fase, 'vencido');
    assert.ok(radios(render()).every((opcion) => opcion.props.disabled));
    assert.equal(boton(render(), 'Ver estado o resultados').props.disabled, false);
  } finally {
    limpiar();
  }
  assert.equal(intervalos, 1);
  assert.equal(intervalosCancelados, 1);
  assert.equal(listenersEliminados, 1);
});

test('una duración ausente o inválida muestra tiempo no disponible y conserva el respaldo interno', async () => {
  for (const limite of [undefined, null, 0, '65']) {
    const { flujo, render } = await preparar({
      cambiosIntento: ({ data }) => {
        data.tiempoLimiteSegundos = limite;
      },
    });
    assert.equal(flujo.obtenerEstado().tiempo.origen, 'requisito-300s');
    assert.equal(flujo.obtenerEstado().segundosRestantes, null);
    assert.match(textos(render()), /Tiempo restante no disponible/);
    assert.doesNotMatch(textos(render()), /05:00/);
  }
});
