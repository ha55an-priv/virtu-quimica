import { httpClient } from '../../../shared/services/httpClient.js';
import { validarIdAcademico as validarId } from './identificadorAcademico.js';
import { errorContratoResultados, validarResultadoCuestionario } from './resultadoCuestionario.js';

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
    // El historial no informa el estado de un intento en curso ni su vencimiento.
    async consultarResultadoHistorico(cuestionarioId, intentoId, totalPreguntas) {
      const id = validarId(cuestionarioId);
      const intento = Number(validarId(intentoId));
      const respuesta = await cliente.get(`/cuestionarios/${id}/historial`);
      const registros = respuesta.data?.data;
      if (respuesta.data?.status !== 'success' || !Array.isArray(registros))
        throw errorContratoResultados();
      const coincidencias = registros.filter((registro) => registro?.id === intento);
      if (coincidencias.length > 1) throw errorContratoResultados();
      const registro = coincidencias[0];
      if (
        !registro ||
        registro.calificacion == null ||
        registro.aprobado == null ||
        registro.aciertos == null
      )
        return null;
      return validarResultadoCuestionario({
        intentoId: intento,
        totalPreguntas,
        aciertos: registro.aciertos,
        calificacion: registro.calificacion,
        aprobado: registro.aprobado,
        numeroIntento: registro.numeroIntento,
        fechaEjecucion: registro.fechaEjecucion,
      });
    },
    // Swagger no define requestBody. No enviar respuestas, nota ni aprobación desde el cliente.
    async finalizarIntento(intentoId) {
      const id = validarId(intentoId);
      const respuesta = await cliente.post(`/intentos/${id}/finalizar`);
      const resultado = datosOficiales(respuesta.data);
      if (resultado.intentoId !== Number(id)) throw errorContratoResultados();
      return validarResultadoCuestionario(resultado);
    },

    // Q-17 valida el estadoEstudiante oficial sin recalcularlo a partir del intento.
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

export const { finalizarIntento, consultarEstadoLeccion, consultarResultadoHistorico } =
  crearServicioResultados();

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
