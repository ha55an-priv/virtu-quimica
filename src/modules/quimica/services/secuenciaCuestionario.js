function idValido(valor) {
  return Number.isSafeInteger(valor) && valor > 0;
}

function textoValido(valor) {
  return typeof valor === 'string' && valor.trim().length > 0;
}

export function errorContratoSecuencia(
  mensaje = 'La respuesta recibida no tiene el formato esperado.',
) {
  const error = new Error(mensaje);
  error.code = 'Q16_CONTRATO_INVALIDO';
  return error;
}

/** Entrada: cuerpo original del POST de inicio, suministrado por Q-15. No inicia intentos. */
export function validarIntentoSecuencial(payload) {
  const datos = payload?.data;
  if (
    payload?.status !== 'success' ||
    !idValido(datos?.intentoId) ||
    !idValido(datos?.leccion?.id)
  ) {
    throw errorContratoSecuencia('No se recibió un intento y una lección válidos.');
  }
  if (
    datos.totalPreguntas !== 5 ||
    !Array.isArray(datos.preguntas) ||
    datos.preguntas.length !== 5
  ) {
    throw errorContratoSecuencia(
      'El cuestionario recibido no contiene las cinco preguntas requeridas.',
    );
  }
  const ids = new Set();
  const preguntas = datos.preguntas.map((pregunta) => {
    if (
      !idValido(pregunta?.id) ||
      ids.has(pregunta.id) ||
      !textoValido(pregunta.enunciado) ||
      !Array.isArray(pregunta.opciones) ||
      pregunta.opciones.length !== 4
    ) {
      throw errorContratoSecuencia(
        'Cada pregunta debe tener un identificador único y cuatro alternativas.',
      );
    }
    ids.add(pregunta.id);
    const opcionesIds = new Set();
    const opciones = pregunta.opciones.map((opcion) => {
      if (!idValido(opcion?.id) || opcionesIds.has(opcion.id) || !textoValido(opcion.texto)) {
        throw errorContratoSecuencia('Se recibió una alternativa inválida o duplicada.');
      }
      opcionesIds.add(opcion.id);
      // Lista permitida: nunca copiar soluciones ni indicadores de corrección antes del envío.
      return Object.freeze({ id: opcion.id, texto: opcion.texto });
    });
    return Object.freeze({
      id: pregunta.id,
      enunciado: pregunta.enunciado,
      opciones: Object.freeze(opciones),
    });
  });
  return Object.freeze({
    intentoId: datos.intentoId,
    leccionId: datos.leccion.id,
    totalPreguntas: datos.totalPreguntas,
    tiempoLimiteSegundos: datos.tiempoLimiteSegundos,
    preguntas: Object.freeze(preguntas),
  });
}

export function crearEstadoSecuencia(payload) {
  const inicial = {
    indice: 0,
    seleccionId: null,
    confirmadas: 0,
    confirmacion: null,
    error: null,
    envioPendiente: false,
  };
  try {
    return Object.freeze({
      ...inicial,
      fase: 'pregunta',
      intento: validarIntentoSecuencial(payload),
    });
  } catch (error) {
    return Object.freeze({ ...inicial, fase: 'error', intento: null, error: error.message });
  }
}

export function obtenerPreguntaActual(estado) {
  return estado.intento?.preguntas[estado.indice] ?? null;
}

export function datosConfirmacion(payload, preguntaId) {
  const datos = payload?.data;
  if (payload?.status !== 'success' || datos?.preguntaId !== preguntaId) {
    throw errorContratoSecuencia('No se recibió una confirmación para la pregunta enviada.');
  }
  return datos;
}

export function validarConfirmacionSecuencial(payload, estado) {
  const pregunta = obtenerPreguntaActual(estado);
  const datos = datosConfirmacion(payload, pregunta.id);
  if (datos.totalPreguntas !== 5 || datos?.respuestasConfirmadas !== estado.indice + 1) {
    throw errorContratoSecuencia('No se pudo verificar la confirmación de la pregunta actual.');
  }
  const { opciones } = pregunta;
  if (
    (datos.esCorrecta !== undefined && typeof datos.esCorrecta !== 'boolean') ||
    (datos.explicacion != null && typeof datos.explicacion !== 'string') ||
    (datos.opcionCorrectaId !== undefined &&
      !opciones.some((opcion) => opcion.id === datos.opcionCorrectaId))
  ) {
    throw errorContratoSecuencia('La retroalimentación recibida no corresponde a esta pregunta.');
  }
  return Object.freeze({
    preguntaId: datos.preguntaId,
    totalPreguntas: datos.totalPreguntas,
    respuestasConfirmadas: datos.respuestasConfirmadas,
    esCorrecta: datos.esCorrecta,
    explicacion: datos.explicacion ?? null,
    opcionCorrectaId: datos.opcionCorrectaId,
  });
}

/** Transiciones internas. La interfaz solo usa seleccionar, enviar y siguiente del controlador. */
export function reducirSecuencia(estado, accion) {
  const pregunta = obtenerPreguntaActual(estado);
  const cambiar = (datos) => Object.freeze({ ...estado, ...datos });
  switch (accion.tipo) {
    case 'abrir-recuperacion':
      return estado.fase === 'vencido' && !estado.envioPendiente
        ? cambiar({ fase: 'recuperacion' })
        : estado;
    case 'vencer':
      return ['pregunta', 'enviando', 'confirmada', 'incierto'].includes(estado.fase)
        ? cambiar({ fase: 'vencido' })
        : estado;
    case 'seleccionar':
      return estado.fase === 'pregunta' &&
        pregunta.opciones.some((opcion) => opcion.id === accion.id)
        ? cambiar({ seleccionId: accion.id })
        : estado;
    case 'enviar':
      return estado.fase === 'pregunta' && estado.seleccionId !== null
        ? cambiar({ fase: 'enviando', error: null, envioPendiente: true })
        : estado;
    case 'confirmar': {
      if (estado.fase !== 'enviando' && !(estado.fase === 'vencido' && estado.envioPendiente))
        return estado;
      const confirmacion = validarConfirmacionSecuencial(accion.payload, estado);
      return cambiar({
        fase: estado.fase === 'vencido' ? 'vencido' : 'confirmada',
        envioPendiente: false,
        confirmadas: confirmacion.respuestasConfirmadas,
        confirmacion,
      });
    }
    case 'fallo':
      if (estado.fase === 'vencido' && estado.envioPendiente) {
        return cambiar({ envioPendiente: false, error: accion.mensaje });
      }
      return estado.fase === 'enviando'
        ? cambiar({ fase: 'incierto', error: accion.mensaje, envioPendiente: false })
        : estado;
    case 'cancelar-envio-local':
      return estado.fase === 'vencido' && estado.envioPendiente
        ? cambiar({ envioPendiente: false })
        : estado;
    case 'siguiente':
      if (estado.fase !== 'confirmada') return estado;
      return estado.indice === 4
        ? cambiar({ fase: 'completado' })
        : cambiar({
            fase: 'pregunta',
            indice: estado.indice + 1,
            seleccionId: null,
            confirmacion: null,
          });
    default:
      return estado;
  }
}
