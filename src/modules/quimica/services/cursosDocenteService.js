import { httpClient } from '../../../shared/services/httpClient';
import { esIdAcademico } from './identificadorAcademico';

export function crearConsultaCursos(cliente = httpClient) {
  return async function obtenerCursos({ signal } = {}) {
    const respuesta = await cliente.get('/docente/cursos', { signal });
    const { status, data } = respuesta.data ?? {};
    if (
      status !== 'success' ||
      !Array.isArray(data) ||
      data.some((curso) => !esIdAcademico(curso?.id)) ||
      new Set(data.map((curso) => String(curso.id))).size !== data.length
    ) {
      throw new Error('El servidor devolvió una lista de cursos con un formato no reconocido.');
    }
    return data;
  };
}

export const obtenerCursos = crearConsultaCursos();
