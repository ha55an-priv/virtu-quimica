import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  mapearContenido,
  mapearLeccionDetalle,
  normalizarEstadoProgreso,
} from '../services/contenidoMappers.js';
import {
  CODIGO_CONTRATO_PROGRESO,
  actualizarEstadoLeccionEnContenido,
  aplicarLeccionActualizada,
  estadoDeLeccion,
  explicacionProgresoLeccion,
  mensajeErrorProgreso,
  puedeMarcarLeccion,
  textoEstadoLeccion,
} from '../services/progresoLeccion.js';

const contenidoReal = {
  status: 'success',
  data: {
    id: 4,
    nombre: 'Química',
    slug: 'quimica',
    resumen: 'Materia real',
    estaHabilitado: true,
    unidades: [
      {
        id: 4,
        titulo: 'Enlaces químicos',
        descripcion: 'Unidad real',
        orden: 1,
        estadoUnidad: 'PENDIENTE',
        totalLecciones: 2,
        lecciones: [
          {
            id: 4,
            titulo: 'Enlaces Covalentes e Iónicos',
            orden: 1,
            tieneCuestionario: false,
            cuestionarioId: null,
            estado: 'PENDIENTE',
          },
          {
            id: 2,
            titulo: 'La Regla de la Cadena',
            orden: 2,
            tieneCuestionario: true,
            cuestionarioId: 30001,
            estado: 'ESTUDIADO',
          },
        ],
      },
    ],
  },
};

test('solo conserva los estados publicados por el backend', () => {
  assert.equal(normalizarEstadoProgreso('PENDIENTE'), 'PENDIENTE');
  assert.equal(normalizarEstadoProgreso('ESTUDIADO'), 'ESTUDIADO');
  assert.equal(normalizarEstadoProgreso('APROBADO'), null);
  assert.equal(normalizarEstadoProgreso(undefined), null);
  assert.equal(normalizarEstadoProgreso(null), null);
});

test('los mapeos de contenido conservan estado, estadoUnidad y estadoEstudiante', () => {
  const contenido = mapearContenido(contenidoReal);
  assert.equal(contenido.unidades[0].estadoUnidad, 'PENDIENTE');
  assert.deepEqual(
    contenido.unidades[0].lecciones.map((leccion) => leccion.estado),
    ['PENDIENTE', 'ESTUDIADO'],
  );

  const detalle = mapearLeccionDetalle({
    status: 'success',
    data: {
      id: 4,
      titulo: 'Enlaces Covalentes e Iónicos',
      definicion: 'Texto',
      ejemplo: 'Ejemplo',
      orden: 1,
      unidad: { id: 4, titulo: 'Enlaces químicos' },
      tieneCuestionario: false,
      cuestionarioId: null,
      tiempoLimiteSegundos: null,
      estadoEstudiante: 'ESTUDIADO',
    },
  });
  assert.equal(detalle.estadoEstudiante, 'ESTUDIADO');
});

test('estadoDeLeccion acepta la forma de la lista y la del detalle', () => {
  assert.equal(estadoDeLeccion({ estado: 'PENDIENTE' }), 'PENDIENTE');
  assert.equal(estadoDeLeccion({ estadoEstudiante: 'ESTUDIADO' }), 'ESTUDIADO');
  assert.equal(estadoDeLeccion({ estado: 'OTRO' }), null);
  assert.equal(estadoDeLeccion(null), null);
});

test('puedeMarcarLeccion exige ESTUDIANTE, sin cuestionario y en PENDIENTE', () => {
  const sinCuestionario = {
    id: 4,
    titulo: 'Lección',
    tieneCuestionario: false,
    estado: 'PENDIENTE',
  };
  assert.equal(puedeMarcarLeccion(sinCuestionario, 'ESTUDIANTE'), true);
  assert.equal(puedeMarcarLeccion(sinCuestionario, 'DOCENTE'), false);
  assert.equal(puedeMarcarLeccion(sinCuestionario, undefined), false);
  assert.equal(
    puedeMarcarLeccion({ ...sinCuestionario, tieneCuestionario: true }, 'ESTUDIANTE'),
    false,
  );
  assert.equal(
    puedeMarcarLeccion({ ...sinCuestionario, estado: 'ESTUDIADO' }, 'ESTUDIANTE'),
    false,
  );
  assert.equal(puedeMarcarLeccion(null, 'ESTUDIANTE'), false);
});

test('textoEstadoLeccion muestra el estado oficial y distingue lecciones con cuestionario', () => {
  assert.equal(textoEstadoLeccion({ estado: 'ESTUDIADO', tieneCuestionario: true }), 'Estudiada');
  assert.equal(textoEstadoLeccion({ estado: 'PENDIENTE', tieneCuestionario: false }), 'Pendiente');
  assert.equal(
    textoEstadoLeccion({ estado: 'PENDIENTE', tieneCuestionario: true }),
    'Pendiente · cuestionario',
  );
  assert.equal(textoEstadoLeccion({ estado: 'DESCONOCIDO' }), null);
});

test('explicacionProgresoLeccion respeta la evaluación y el rol', () => {
  assert.match(
    explicacionProgresoLeccion({ estado: 'PENDIENTE', tieneCuestionario: true }, 'ESTUDIANTE'),
    /4 respuestas correctas de 5/,
  );
  assert.match(
    explicacionProgresoLeccion({ estado: 'PENDIENTE', tieneCuestionario: false }, 'ESTUDIANTE'),
    /marcar la lección como estudiada/i,
  );
  assert.match(explicacionProgresoLeccion({ estado: null }, 'DOCENTE'), /cuentas de estudiante/i);
});

test('actualizarEstadoLeccionEnContenido cambia solo la lección confirmada sin mutar', () => {
  const contenido = mapearContenido(contenidoReal);
  const actualizado = actualizarEstadoLeccionEnContenido(contenido, {
    leccionId: 4,
    estado: 'ESTUDIADO',
  });
  assert.notEqual(actualizado, contenido);
  assert.equal(actualizado.unidades[0].lecciones[0].estado, 'ESTUDIADO');
  assert.equal(actualizado.unidades[0].lecciones[1].estado, 'ESTUDIADO');
  assert.equal(contenido.unidades[0].lecciones[0].estado, 'PENDIENTE');
  assert.equal(actualizado.unidades[0].estadoUnidad, 'PENDIENTE');
});

test('actualizarEstadoLeccionEnContenido ignora estados desconocidos o ids ajenos', () => {
  const contenido = mapearContenido(contenidoReal);
  assert.equal(
    actualizarEstadoLeccionEnContenido(contenido, { leccionId: 4, estado: 'APROBADO' }),
    contenido,
  );
  assert.equal(
    actualizarEstadoLeccionEnContenido(contenido, { leccionId: 99, estado: 'ESTUDIADO' }),
    contenido,
  );
});

test('aplicarLeccionActualizada usa la respuesta fresca de Q-17', () => {
  const contenido = mapearContenido(contenidoReal);
  const actualizado = aplicarLeccionActualizada(contenido, {
    id: 2,
    estadoEstudiante: 'PENDIENTE',
  });
  assert.equal(actualizado.unidades[0].lecciones[1].estado, 'PENDIENTE');
  assert.equal(actualizado.unidades[0].lecciones[0].estado, 'PENDIENTE');
  assert.equal(
    aplicarLeccionActualizada(contenido, { id: 2, estadoEstudiante: 'OTRO' }),
    contenido,
  );
});

test('mensajeErrorProgreso traduce el contrato y los rechazos del servidor', () => {
  const contrato = Object.assign(new Error('Contrato inválido'), {
    code: CODIGO_CONTRATO_PROGRESO,
  });
  assert.equal(mensajeErrorProgreso(contrato), 'Contrato inválido');
  assert.match(mensajeErrorProgreso(new TypeError('id')), /identificador válido/i);
  assert.match(mensajeErrorProgreso({ response: { status: 401 } }), /sesión/i);
  assert.match(mensajeErrorProgreso({ response: { status: 403 } }), /permiso/i);
  assert.match(mensajeErrorProgreso({ response: { status: 404 } }), /no se encontró/i);
  assert.match(mensajeErrorProgreso({ response: { status: 400 } }), /cuestionario/i);
  assert.match(mensajeErrorProgreso({ code: 'ERR_NETWORK' }), /conectar/i);
  assert.equal(
    mensajeErrorProgreso({ response: { data: { message: 'Mensaje del backend' } } }),
    'Mensaje del backend',
  );
});
