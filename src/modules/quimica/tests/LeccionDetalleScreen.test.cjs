/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

// Render aislado del JSX real. No es una prueba en dispositivo ni una llamada HTTP real.
const progreso = import('../services/progresoLeccion.js');
const cuestionarios = import('../services/cuestionariosService.js');
const fixtures = import('../__tests__/fixtures/cuestionarioSecuencial.mjs');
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

async function montarPantalla({ obtenerLeccion, marcarEstudiada, iniciarCuestionario }) {
  const modulos = await progreso;
  const servicio = await cuestionarios;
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
      useSyncExternalStore: (_suscribir, obtenerEstado) => obtenerEstado(),
      useState: (inicial) => {
        const posicion = indice++;
        if (!(posicion in estados))
          estados[posicion] = typeof inicial === 'function' ? inicial() : inicial;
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
    '../services/contenidoMappers': require('../services/contenidoMappers.js'),
    '../services/contenidoMappers.js': require('../services/contenidoMappers.js'),
    '../services/contenidosService': { obtenerLeccion },
    '../services/contenidosService.js': { obtenerLeccion },
    '../services/cuestionarioConResultados': {
      crearCuestionarioConResultados: (opciones) => ({ ...opciones }),
    },
    '../services/cuestionarioConResultados.js': {
      crearCuestionarioConResultados: (opciones) => ({ ...opciones }),
    },
    '../services/cuestionariosService': { iniciarCuestionario },
    '../services/cuestionariosService.js': { ...servicio, iniciarCuestionario },
    '../services/identificadorAcademico': require('../services/identificadorAcademico.js'),
    '../services/identificadorAcademico.js': require('../services/identificadorAcademico.js'),
    '../services/progresoLeccion': modulos,
    '../services/progresoLeccion.js': modulos,
    '../services/progresoLeccionService': { marcarLeccionEstudiada: marcarEstudiada },
    '../services/progresoLeccionService.js': { marcarLeccionEstudiada: marcarEstudiada },
    './CuestionarioSecuencialScreen': 'CuestionarioSecuencialScreen',
    './CuestionarioSecuencialScreen.jsx': 'CuestionarioSecuencialScreen',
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
  assert.ok(boton(arbol, 'Iniciar cuestionario'));
  cancelar();
});

test('doble pulsación inicia una vez y el regreso aplica el progreso oficial al detalle y al listado', async () => {
  let llamadas = 0;
  let actualizacion;
  let resolver;
  const inicio = new Promise((resolve) => {
    resolver = resolve;
  });
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    iniciarCuestionario: (id, opciones) => {
      llamadas++;
      assert.equal(id, 30);
      assert.equal(opciones.leccionId, 4);
      opciones.antesDeEnviar();
      return inicio;
    },
  });
  const vista = pantalla.abrir({
    leccion,
    rol: 'ESTUDIANTE',
    onLeccionActualizada: (progreso) => {
      actualizacion = progreso;
    },
  });
  const cancelar = await cargar(pantalla, vista);
  const iniciar = boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress;
  iniciar();
  iniciar();
  assert.equal(llamadas, 1);
  assert.equal(boton(pantalla.render(vista), 'Iniciar cuestionario').props.disabled, true);
  const intento = { data: { intentoId: 77 } };
  resolver(intento);
  await ciclo();
  const cuestionario = pantalla.render(vista);
  assert.equal(cuestionario.type, 'CuestionarioSecuencialScreen');
  assert.equal(cuestionario.props.flujo.intento, intento);
  assert.equal(cuestionario.props.flujo.cuestionarioId, 30);
  assert.ok(Number.isFinite(cuestionario.props.flujo.referenciaLocalMs));
  await cuestionario.props.onVolver({ id: 4, estadoEstudiante: 'ESTUDIADO' });
  assert.equal(actualizacion.leccionId, 4);
  assert.equal(actualizacion.estado, 'ESTUDIADO');
  assert.match(textos(pantalla.render(vista)), /Estudiada/);
  cancelar();
});

test('BUG-01/BUG-02: onSalir regresa al detalle y refresca sin modificar progreso ni iniciar otro intento', async () => {
  let inicios = 0,
    lecturas = 0,
    actualizaciones = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => {
      lecturas++;
      if (lecturas > 1) throw new Error('red');
      return { ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 };
    },
    iniciarCuestionario: async () => {
      inicios++;
      return { data: { intentoId: 91 } };
    },
  });
  const vista = pantalla.abrir({
    leccion,
    rol: 'ESTUDIANTE',
    onLeccionActualizada: () => actualizaciones++,
  });
  const limpiar = await cargar(pantalla, vista);
  boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress();
  await ciclo();
  const cuestionario = pantalla.render(vista);
  assert.equal(typeof cuestionario.props.onSalir, 'function');
  cuestionario.props.onSalir();
  assert.notEqual(pantalla.render(vista).type, 'CuestionarioSecuencialScreen');
  const limpiarRecarga = pantalla.iniciarEfecto();
  await ciclo();
  assert.match(textos(pantalla.render(vista)), /No se pudo/);
  assert.equal(inicios, 1);
  assert.equal(lecturas, 2);
  assert.equal(actualizaciones, 0);
  limpiarRecarga();
  limpiar();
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

test('tras regresar a una lección pendiente, otro inicio conserva solo el nuevo intento oficial', async () => {
  const { crearIntentoMock } = await fixtures;
  const intentos = [91, 92].map((intentoId, indice) => {
    const intento = crearIntentoMock();
    Object.assign(intento.data, {
      intentoId,
      numeroIntento: indice + 1,
      tiempoLimiteSegundos: 300,
      leccion: { id: leccion.id, titulo: leccion.titulo },
    });
    return intento;
  });
  let llamadas = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    iniciarCuestionario: async () => intentos[llamadas++],
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);
  boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress();
  await ciclo();
  const primerCuestionario = pantalla.render(vista);
  assert.equal(primerCuestionario.props.flujo.intento.data.intentoId, 91);
  await primerCuestionario.props.onVolver({ id: leccion.id, estadoEstudiante: 'PENDIENTE' });
  const detalle = pantalla.render(vista);
  assert.match(textos(detalle), /Pendiente/);
  assert.equal(boton(detalle, 'Iniciar cuestionario').props.disabled, false);
  boton(detalle, 'Iniciar cuestionario').props.onPress();
  await ciclo();
  const segundoCuestionario = pantalla.render(vista);
  assert.notEqual(segundoCuestionario.props.flujo, primerCuestionario.props.flujo);
  assert.equal(segundoCuestionario.props.flujo.intento.data.intentoId, 92);
  assert.equal(llamadas, 2);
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

test('la pérdida de conexión al iniciar informa que no se puede comprobar y no envía un segundo POST', async () => {
  let llamadas = 0;
  let volvió = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    iniciarCuestionario: async () => {
      llamadas++;
      throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
    },
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE', onVolver: () => volvió++ });
  const cancelar = await cargar(pantalla, vista);
  const iniciar = boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress;
  iniciar();
  await ciclo();
  const detalle = pantalla.render(vista);
  assert.match(textos(detalle), /No se pudo confirmar el inicio/);
  assert.match(textos(detalle), /No se pudo conectar con el servidor/);
  assert.match(textos(detalle), /No es posible comprobar si el servidor registró el intento/);
  assert.equal(boton(detalle, 'Iniciar cuestionario').props.disabled, true);
  assert.equal(
    nodos(detalle).some((nodo) => nodo.type === 'CuestionarioSecuencialScreen'),
    false,
  );
  iniciar();
  assert.equal(llamadas, 1);
  boton(detalle, 'Volver a unidades y lecciones').props.onPress();
  assert.equal(volvió, 1);
  assert.equal(llamadas, 1);
  cancelar();
});

test('BUG-03: un rechazo HTTP 400 habilita nuevamente Iniciar cuestionario para reintentar', async () => {
  let llamadas = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    iniciarCuestionario: async () => {
      llamadas++;
      if (llamadas === 1) {
        throw { response: { status: 400 } };
      }
      return { data: { intentoId: 88 } };
    },
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);

  boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress();
  await ciclo();
  const conError = pantalla.render(vista);
  assert.match(textos(conError), /No se pudo confirmar el inicio/);
  assert.equal(boton(conError, 'Iniciar cuestionario').props.disabled, false);

  boton(conError, 'Iniciar cuestionario').props.onPress();
  await ciclo();
  const activo = pantalla.render(vista);
  assert.equal(llamadas, 2);
  assert.equal(activo.type, 'CuestionarioSecuencialScreen');
  assert.equal(activo.props.flujo.intento.data.intentoId, 88);
  cancelar();
});
for (const [caso, fallo] of [
  ['HTTP 408', { response: { status: 408 } }],
  ['HTTP 409', { response: { status: 409 } }],
  ['HTTP 500', { response: { status: 500 } }],
  ['un intento inválido', { code: 'Q16_CONTRATO_INVALIDO', message: 'El intento es inválido.' }],
]) {
  test(`el inicio incierto por ${caso} conserva el bloqueo y no repite el POST`, async () => {
    let llamadas = 0;
    const pantalla = await montarPantalla({
      obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
      iniciarCuestionario: async () => {
        llamadas++;
        throw fallo;
      },
    });
    const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
    const cancelar = await cargar(pantalla, vista);
    const iniciar = boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress;
    iniciar();
    await ciclo();
    const detalle = pantalla.render(vista);
    assert.match(textos(detalle), /No es posible comprobar si el servidor registró el intento/);
    if (fallo.message) assert.ok(textos(detalle).includes(fallo.message));
    assert.equal(boton(detalle, 'Iniciar cuestionario').props.disabled, true);
    iniciar();
    assert.equal(llamadas, 1);
    cancelar();
  });
}

test('modo avión antes del POST permite otro toque tras volver la red', async () => {
  const { crearServicioCuestionarios } = await cuestionarios;
  const { crearIntentoMock } = await fixtures;
  const intento = crearIntentoMock();
  intento.data.leccion.id = leccion.id;
  let conectado = false;
  let posts = 0;
  const pantalla = await montarPantalla({
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    ...crearServicioCuestionarios({
      get: async () => {
        if (!conectado) throw Object.assign(new Error('red'), { code: 'ERR_NETWORK' });
      },
      post: async () => {
        posts++;
        return { data: intento };
      },
    }),
  });
  const vista = pantalla.abrir({ leccion, rol: 'ESTUDIANTE' });
  const cancelar = await cargar(pantalla, vista);
  boton(pantalla.render(vista), 'Iniciar cuestionario').props.onPress();
  await ciclo();

  const error = pantalla.render(vista);
  assert.match(textos(error), /No se envió la solicitud de inicio/);
  assert.match(textos(error), /Puedes reintentar/);
  assert.equal(boton(error, 'Iniciar cuestionario').props.disabled, false);
  assert.equal(posts, 0);

  conectado = true;
  await ciclo();
  assert.equal(posts, 0);
  boton(error, 'Iniciar cuestionario').props.onPress();
  await ciclo();
  assert.equal(posts, 1);
  assert.equal(pantalla.render(vista).props.flujo.intento, intento);
  cancelar();
});

test('reabrir una lección mantiene bloqueados el inicio en curso y el inicio incierto', async () => {
  let rechazar;
  let posts = 0;
  const pendiente = new Promise((_resolve, reject) => {
    rechazar = reject;
  });
  const props = { leccion, rol: 'ESTUDIANTE', perfilSesion: {} };
  const opciones = {
    obtenerLeccion: async () => ({ ...detalleBase, tieneCuestionario: true, cuestionarioId: 30 }),
    iniciarCuestionario: async () => {
      posts++;
      return pendiente;
    },
  };
  const primera = await montarPantalla(opciones);
  const vista = primera.abrir(props);
  const cancelarPrimera = await cargar(primera, vista);
  boton(primera.render(vista), 'Iniciar cuestionario').props.onPress();
  cancelarPrimera();

  const segunda = await montarPantalla(opciones);
  const nuevaVista = segunda.abrir(props);
  const cancelarSegunda = await cargar(segunda, nuevaVista);
  assert.equal(boton(segunda.render(nuevaVista), 'Iniciar cuestionario').props.disabled, true);

  rechazar(Object.assign(new Error('red después del POST'), { code: 'ERR_NETWORK' }));
  await ciclo();
  cancelarSegunda();

  const tercera = await montarPantalla(opciones);
  const vistaTrasFallo = tercera.abrir(props);
  const cancelarTercera = await cargar(tercera, vistaTrasFallo);
  const detalle = tercera.render(vistaTrasFallo);
  assert.match(textos(detalle), /no habilita otro inicio durante esta sesión/);
  const inicio = boton(detalle, 'Iniciar cuestionario');
  assert.equal(inicio.props.disabled, true);
  inicio.props.onPress();
  assert.equal(posts, 1);
  cancelarTercera();
});
