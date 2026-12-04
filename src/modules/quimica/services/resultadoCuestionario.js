export function errorContratoResultados() {
  const error = new Error('La API devolvió resultados o progreso con un contrato no reconocido.');
  error.code = 'Q17_CONTRATO_INVALIDO';
  return error;
}

function enteroPositivo(valor) {
  return Number.isSafeInteger(valor) && valor > 0;
}

function textoValido(valor) {
  return typeof valor === 'string' && valor.trim().length > 0;
}

/** Valida los datos oficiales sin convertir tipos ni calcular nota o aprobación. */
export function validarResultadoCuestionario(resultado) {
  if (
    !resultado ||
    !enteroPositivo(resultado.intentoId) ||
    !enteroPositivo(resultado.totalPreguntas) ||
    !Number.isInteger(resultado.aciertos) ||
    resultado.aciertos < 0 ||
    resultado.aciertos > resultado.totalPreguntas ||
    typeof resultado.calificacion !== 'number' ||
    !Number.isFinite(resultado.calificacion) ||
    typeof resultado.aprobado !== 'boolean'
  ) {
    throw errorContratoResultados();
  }
  for (const campo of ['leccionCompletada', 'unidadCompletada']) {
    if (resultado[campo] !== undefined && typeof resultado[campo] !== 'boolean') {
      throw errorContratoResultados();
    }
  }

  const retroalimentacion = resultado.retroalimentacion ?? [];
  if (!Array.isArray(retroalimentacion)) throw errorContratoResultados();
  const preguntas = new Set();
  const detalle = retroalimentacion.map((respuesta) => {
    if (
      !respuesta ||
      !enteroPositivo(respuesta.preguntaId) ||
      preguntas.has(respuesta.preguntaId) ||
      !textoValido(respuesta.enunciado) ||
      !textoValido(respuesta.opcionCorrectaTexto) ||
      typeof respuesta.acerto !== 'boolean'
    ) {
      throw errorContratoResultados();
    }
    for (const campo of ['opcionSeleccionadaTexto', 'solucion']) {
      if (respuesta[campo] != null && typeof respuesta[campo] !== 'string') {
        throw errorContratoResultados();
      }
    }
    preguntas.add(respuesta.preguntaId);
    return Object.freeze({ ...respuesta });
  });
  return Object.freeze({ ...resultado, retroalimentacion: Object.freeze(detalle) });
}

export function presentarResultadoCuestionario(datos) {
  const resultado = validarResultadoCuestionario(datos);
  let advertencia = null;
  if (resultado.totalPreguntas !== 5) {
    advertencia =
      'La API informa una cantidad distinta de cinco preguntas. Se muestra su resultado oficial; no se aplica un umbral local.';
  } else if (resultado.aprobado !== resultado.aciertos >= 4) {
    advertencia =
      'La aprobación informada por la API no coincide con la regla 4/5. Se conserva el resultado oficial; solicita su revisión.';
  }
  return Object.freeze({
    ...resultado,
    puntajeTexto: String(resultado.calificacion),
    aciertosTexto: `${resultado.aciertos}/${resultado.totalPreguntas}`,
    estadoTexto: resultado.aprobado ? 'Aprobado' : 'Reprobado',
    advertencia,
  });
}
