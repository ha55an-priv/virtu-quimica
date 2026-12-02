import { httpClient } from '../../../shared/services/httpClient';
import { validarIdAcademico } from './identificadorAcademico';

/** cursoId pertenece al contexto de navegación y no al contrato HTTP del reporte. */
export function crearConsultaRendimiento(cliente = httpClient) {
  return async function obtenerRendimiento(estudianteId, leccionId, { signal } = {}) {
    const estudiante = validarIdAcademico(estudianteId);
    const leccion = validarIdAcademico(leccionId);
    const respuesta = await cliente.get(`/docente/estudiantes/${estudiante}/lecciones/${leccion}`, {
      signal,
    });
    if (respuesta.status === 204) return null;

    const { status, data } = respuesta.data ?? {};
    if (status === 'success' && data === null) return null;
    if (status !== 'success' || !data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('El servidor devolvió un reporte con un formato no reconocido.');
    }
    if (
      (data.estudiante?.id != null && String(data.estudiante.id) !== estudiante) ||
      (data.leccion?.id != null && String(data.leccion.id) !== leccion)
    ) {
      throw new Error('El reporte recibido corresponde a otro estudiante o lección.');
    }
    return data;
  };
}

export const obtenerRendimiento = crearConsultaRendimiento();
