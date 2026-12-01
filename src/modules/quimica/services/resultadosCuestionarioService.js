import { httpClient } from '../../../shared/services/httpClient';

export function errorContratoResultados() {
  const error = new Error('La API devolvió resultados o progreso con un contrato no reconocido.');
  error.code = 'Q17_CONTRATO_INVALIDO';
  return error;
}

function validarId(id) {
  if (
    !['number', 'string'].includes(typeof id) ||
    !/^[1-9]\d*$/.test(String(id)) ||
    !Number.isSafeInteger(Number(id))
  ) {
    throw new TypeError('Se requiere un identificador entero positivo.');
  }
  return String(id);
}

function datosOficiales(payload) {
  if (
    payload?.status !== 'success' ||
    !payload.data ||
    typeof payload.data !== 'object' ||
    Array.isArray(payload.data)
  ) {
    throw errorContratoResultados();
  }
  return payload.data;
}

/** Inyección del transporte solo para pruebas; producción reutiliza el cliente autenticado. */
export function crearServicioResultados(cliente = httpClient) {
  return {
    // Swagger no define requestBody. No enviar respuestas, nota ni aprobación desde el cliente.
    async finalizarIntento(intentoId) {
      const id = validarId(intentoId);
      const respuesta = await cliente.post(`/intentos/${id}/finalizar`);
      const resultado = datosOficiales(respuesta.data);
      if (resultado.intentoId !== Number(id)) throw errorContratoResultados();
      return resultado;
    },

    // El mapper de Q-13 omite estadoEstudiante; consultar el contrato original sin modificarlo.
    async consultarEstadoLeccion(leccionId, { signal } = {}) {
      const id = validarId(leccionId);
      const respuesta = await cliente.get(`/lecciones/${id}`, { signal });
      const leccion = datosOficiales(respuesta.data);
      if (
        leccion.id !== Number(id) ||
        !['PENDIENTE', 'ESTUDIADO'].includes(leccion.estadoEstudiante)
      ) {
        throw errorContratoResultados();
      }
      return leccion;
    },
  };
}

export const { finalizarIntento, consultarEstadoLeccion } = crearServicioResultados();

// Mensajes de interfaz, no una afirmación de códigos documentados para finalizar.
// El error Axios original se conserva para que el cliente central gestione la sesión.
export function mensajeErrorResultados(error) {
  if (error?.code === 'Q17_CONTRATO_INVALIDO') return error.message;
  if (error instanceof TypeError) return 'Faltan identificadores válidos del intento o la lección.';
  const status = error?.response?.status;
  if (status === 401) return 'Tu sesión no es válida. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para realizar esta operación.';
  if (status === 404) return 'El servidor no encontró el recurso solicitado.';
  if (status) return `El servidor no pudo completar la solicitud (HTTP ${status}).`;
  return 'No se pudo confirmar la operación con el servidor. Revisa tu conexión.';
}
