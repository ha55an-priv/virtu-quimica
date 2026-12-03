import { httpClient } from '../../../shared/services/httpClient';
import { esIdAcademico, validarIdAcademico } from './identificadorAcademico';

export function crearConsultaEstudiantes(cliente = httpClient) {
  return async function obtenerEstudiantes(cursoId, { signal } = {}) {
    const id = validarIdAcademico(cursoId);
    const respuesta = await cliente.get(`/docente/cursos/${id}/estudiantes`, { signal });
    const { status, data } = respuesta.data ?? {};
    if (
      status !== 'success' ||
      !esIdAcademico(data?.curso?.id) ||
      String(data.curso.id) !== id ||
      !Array.isArray(data.estudiantes) ||
      data.estudiantes.some((estudiante) => !esIdAcademico(estudiante?.estudianteId)) ||
      new Set(data.estudiantes.map((estudiante) => String(estudiante.estudianteId))).size !==
        data.estudiantes.length
    ) {
      throw new Error('El servidor devolvió estudiantes con un formato o curso no reconocido.');
    }
    return data;
  };
}

export const obtenerEstudiantes = crearConsultaEstudiantes();
