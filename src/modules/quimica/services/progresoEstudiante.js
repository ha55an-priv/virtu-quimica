export const CODIGO_CONTRATO_PROGRESO_GLOBAL = 'Q14B_CONTRATO_INVALIDO';

export function errorContratoProgresoGlobal() {
  const error = new Error('La API devolvió un resumen de progreso no reconocido.');
  error.code = CODIGO_CONTRATO_PROGRESO_GLOBAL;
  return error;
}

function enteroNoNegativo(valor) {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

function enteroPositivo(valor) {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

/**
 * Valida y conserva el resumen oficial de `GET /estudiantes/progreso`.
 *
 * El servidor es la autoridad: no se recalcula el porcentaje ni se infiere el total
 * a partir de las unidades de Química. Solo se rechazan formas que no cumplen el
 * contrato publicado para no mostrar cifras inventadas.
 */
export function mapearProgresoGlobal(payload) {
  if (
    payload?.status !== 'success' ||
    !payload.data ||
    typeof payload.data !== 'object' ||
    Array.isArray(payload.data)
  ) {
    throw errorContratoProgresoGlobal();
  }

  const data = payload.data;
  if (
    !enteroNoNegativo(data.totalLecciones) ||
    !enteroNoNegativo(data.totalEstudiadas) ||
    data.totalEstudiadas > data.totalLecciones
  ) {
    throw errorContratoProgresoGlobal();
  }

  if (
    typeof data.porcentajeGlobal !== 'number' ||
    !Number.isFinite(data.porcentajeGlobal) ||
    data.porcentajeGlobal < 0 ||
    data.porcentajeGlobal > 100
  ) {
    throw errorContratoProgresoGlobal();
  }

  const ids = data.leccionesEstudiadasIds;
  if (!Array.isArray(ids) || !ids.every(enteroPositivo)) {
    throw errorContratoProgresoGlobal();
  }
  if (new Set(ids.map(String)).size !== ids.length) {
    throw errorContratoProgresoGlobal();
  }

  return Object.freeze({
    totalLecciones: data.totalLecciones,
    totalEstudiadas: data.totalEstudiadas,
    porcentajeGlobal: data.porcentajeGlobal,
    leccionesEstudiadasIds: Object.freeze([...ids]),
  });
}

/** Formato de presentación; no redondea el valor que informó el servidor. */
export function formatearPorcentajeGlobal(porcentaje) {
  if (typeof porcentaje !== 'number' || !Number.isFinite(porcentaje)) return null;
  return Number.isInteger(porcentaje) ? String(porcentaje) : porcentaje.toFixed(1);
}

export function textoProgresoGlobal(progreso) {
  if (!progreso) return null;
  const total = progreso.totalLecciones;
  const estudiadas = progreso.totalEstudiadas;
  const lecciones = total === 1 ? '1 lección' : `${total} lecciones`;
  return `${estudiadas} de ${lecciones} estudiadas`;
}

/** Traduce el contrato y los rechazos del servidor sin inventar un porcentaje. */
export function mensajeErrorProgresoGlobal(error) {
  if (error?.code === CODIGO_CONTRATO_PROGRESO_GLOBAL) return error.message;
  const status = error?.response?.status;
  if (status === 401) return 'Tu sesión no es válida. Vuelve a iniciar sesión.';
  if (status === 403) return 'El progreso global solo está disponible para estudiantes.';
  if (status === 404) return 'El servidor no encontró el resumen de progreso.';
  if (error?.code === 'ECONNABORTED') return 'El servidor tardó demasiado. Intenta de nuevo.';
  if (error?.code === 'ERR_NETWORK') return 'No se pudo conectar con el servidor.';
  return 'No se pudo consultar el progreso global. Intenta de nuevo.';
}
