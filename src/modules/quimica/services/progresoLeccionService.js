import { httpClient } from '../../../shared/services/httpClient';
import { validarIdAcademico } from './identificadorAcademico';
import { errorContratoProgreso, mensajeErrorProgreso } from './progresoLeccion';

function enteroPositivo(valor) {
  return (
    ['number', 'string'].includes(typeof valor) &&
    /^[1-9]\d*$/.test(String(valor)) &&
    Number.isSafeInteger(Number(valor))
  );
}

/**
 * Valida la respuesta real de POST /lecciones/:id/marcar-estudiado.
 * No acepta un estado calculado por el cliente ni un id distinto al solicitado.
 */
export function mapearRespuestaMarcado(payload, leccionEsperada) {
  if (
    payload?.status !== 'success' ||
    !payload.data ||
    typeof payload.data !== 'object' ||
    Array.isArray(payload.data)
  ) {
    throw errorContratoProgreso();
  }

  const data = payload.data;
  if (
    !enteroPositivo(data.leccionId) ||
    String(data.leccionId) !== String(leccionEsperada) ||
    data.estado !== 'ESTUDIADO'
  ) {
    throw errorContratoProgreso();
  }
  if (data.unidadCompletada !== undefined && typeof data.unidadCompletada !== 'boolean') {
    throw errorContratoProgreso();
  }
  if (data.fechaCompletado != null && typeof data.fechaCompletado !== 'string') {
    throw errorContratoProgreso();
  }
  if (data.titulo != null && typeof data.titulo !== 'string') {
    throw errorContratoProgreso();
  }

  return Object.freeze({
    leccionId: Number(data.leccionId),
    titulo: typeof data.titulo === 'string' ? data.titulo : null,
    estado: data.estado,
    fechaCompletado: data.fechaCompletado ?? null,
    unidadId: data.unidadId ?? null,
    unidadCompletada: data.unidadCompletada ?? null,
  });
}

/** Inyección del transporte solo para pruebas; producción usa el cliente autenticado central. */
export function crearServicioProgreso(cliente = httpClient) {
  return {
    // Swagger no define cuerpo para esta operación. No se envían estados ni fechas.
    async marcarLeccionEstudiada(leccionId) {
      const id = validarIdAcademico(leccionId);
      const respuesta = await cliente.post(`/lecciones/${id}/marcar-estudiado`);
      return mapearRespuestaMarcado(respuesta.data, id);
    },
  };
}

export const { marcarLeccionEstudiada } = crearServicioProgreso();

export { mensajeErrorProgreso };
