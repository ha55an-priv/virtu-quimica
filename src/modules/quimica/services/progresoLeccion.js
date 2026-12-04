import { normalizarEstadoProgreso } from './contenidoMappers.js';
import { mensajeErrorContenido } from './contenidoMappers.js';

export const CODIGO_CONTRATO_PROGRESO = 'Q14_CONTRATO_INVALIDO';
export const ROL_ESTUDIANTE = 'ESTUDIANTE';

export function errorContratoProgreso() {
  const error = new Error('La API devolvió un estado de progreso no reconocido.');
  error.code = CODIGO_CONTRATO_PROGRESO;
  return error;
}

/** El backend puede entregar el estado como `estado` (lista) o `estadoEstudiante` (detalle). */
export function estadoDeLeccion(leccion) {
  if (!leccion || typeof leccion !== 'object') return null;
  return normalizarEstadoProgreso(leccion.estado ?? leccion.estadoEstudiante);
}

/**
 * Regla de presentación, no de cálculo:
 * solo una lección sin cuestionario, pendiente y de un estudiante puede marcarse a mano.
 * El backend sigue siendo la autoridad y puede rechazar la operación.
 */
export function puedeMarcarLeccion(leccion, rol) {
  if (!leccion || typeof leccion !== 'object') return false;
  if (leccion.tieneCuestionario !== false) return false;
  if (estadoDeLeccion(leccion) !== 'PENDIENTE') return false;
  return rol === ROL_ESTUDIANTE;
}

/** Etiqueta visual basada únicamente en el estado informado por el servidor. */
export function textoEstadoLeccion(leccion) {
  const estado = estadoDeLeccion(leccion);
  if (estado === 'ESTUDIADO') return 'Estudiada';
  if (estado !== 'PENDIENTE') return null;
  return leccion?.tieneCuestionario === true ? 'Pendiente · cuestionario' : 'Pendiente';
}

/** Explicación para lecciones que no pueden marcarse manualmente. */
export function explicacionProgresoLeccion(leccion, rol) {
  const estado = estadoDeLeccion(leccion);
  if (estado === 'ESTUDIADO') return 'El backend confirma que esta lección está estudiada.';
  if (estado !== 'PENDIENTE') {
    return rol === ROL_ESTUDIANTE
      ? 'El backend no informó un estado de progreso para esta lección.'
      : 'El estado de progreso se muestra en las cuentas de estudiante.';
  }
  if (rol !== ROL_ESTUDIANTE) {
    return 'El estado de progreso se muestra en las cuentas de estudiante.';
  }
  if (leccion?.tieneCuestionario === true) {
    return 'Esta lección tiene cuestionario: se marcará como estudiada cuando el backend registre su aprobación, con al menos 4 respuestas correctas de 5.';
  }
  return 'Puedes marcar la lección como estudiada cuando termines de leerla.';
}

/**
 * Aplica al listado el estado que devolvió el servidor para una lección.
 * No recalcula el estado de la unidad ni porcentajes: esos valores se vuelven a consultar.
 */
export function actualizarEstadoLeccionEnContenido(contenido, actualizacion) {
  const estado = normalizarEstadoProgreso(actualizacion?.estado);
  const leccionId = actualizacion?.leccionId;
  if (!contenido || !Array.isArray(contenido.unidades) || estado === null) return contenido;
  if (leccionId === null || leccionId === undefined) return contenido;

  const idBuscado = String(leccionId);
  let encontrada = false;
  const unidades = contenido.unidades.map((unidad) => {
    if (!Array.isArray(unidad.lecciones)) return unidad;
    let unidadCambiada = false;
    const lecciones = unidad.lecciones.map((leccion) => {
      if (String(leccion.id) !== idBuscado) return leccion;
      encontrada = true;
      if (leccion.estado === estado) return leccion;
      unidadCambiada = true;
      return { ...leccion, estado };
    });
    return unidadCambiada ? { ...unidad, lecciones } : unidad;
  });

  return encontrada ? { ...contenido, unidades } : contenido;
}

/**
 * Aplica al listado la lección fresca que Q-17 obtuvo al volver del cuestionario.
 * Solo acepta el `estadoEstudiante` publicado por `GET /lecciones/:id`; no infiere
 * aprobación, fechas ni porcentajes a partir del resultado del intento.
 */
export function aplicarLeccionActualizada(contenido, leccion) {
  const estado = estadoDeLeccion(leccion);
  if (estado === null || leccion?.id === null || leccion?.id === undefined) return contenido;
  return actualizarEstadoLeccionEnContenido(contenido, { leccionId: leccion.id, estado });
}

export function mensajeErrorProgreso(error) {
  if (error?.code === CODIGO_CONTRATO_PROGRESO) return error.message;
  if (error instanceof TypeError) return 'Falta un identificador válido para la lección.';
  const status = error?.response?.status;
  if (status === 401) return 'Tu sesión no es válida. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para registrar progreso en esta lección.';
  if (status === 404) return 'No se encontró la lección en el servidor.';
  if (status === 400) {
    return 'Esta lección no se puede marcar manualmente. Si tiene cuestionario, se marcará al aprobarlo.';
  }
  if (error?.code === 'ECONNABORTED') return 'El servidor tardó demasiado. Intenta de nuevo.';
  if (error?.code === 'ERR_NETWORK') return 'No se pudo conectar con el servidor.';
  const delApi = error?.response?.data?.message;
  if (typeof delApi === 'string' && delApi.trim()) return delApi.trim();
  return 'No se pudo actualizar el progreso. Intenta de nuevo.';
}
