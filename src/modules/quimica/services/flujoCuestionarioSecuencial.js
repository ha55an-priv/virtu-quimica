import {
  crearEstadoSecuencia,
  obtenerPreguntaActual,
  reducirSecuencia,
} from './secuenciaCuestionario';
import { crearReferenciaTiempo } from './tiempoIntento';

function mensajeErrorEnvio(error) {
  if (error?.code === 'Q16_CONTRATO_INVALIDO') return error.message;
  const status = error?.response?.status;
  if (status === 401) return 'La sesión no es válida. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para enviar esta respuesta.';
  if (status) return `El servidor rechazó o no pudo completar el envío (HTTP ${status}).`;
  return 'No se pudo confirmar la respuesta con el servidor. Revisa tu conexión.';
}

/**
 * Una instancia por intento. Q-15 inyecta responder(intentoId, cuerpo) => cuerpo HTTP de éxito.
 * No crea intentos, clientes HTTP ni confirmaciones locales.
 */
export function crearFlujoCuestionarioSecuencial({
  intento,
  responder,
  ahora = Date.now,
  referenciaLocalMs,
}) {
  let estado = crearEstadoSecuencia(intento);
  const tiempo = crearReferenciaTiempo(intento?.data, referenciaLocalMs, ahora);
  estado = Object.freeze({ ...estado, tiempo });
  if (estado.intento && typeof responder !== 'function') {
    estado = Object.freeze({
      ...estado,
      fase: 'error',
      error: 'No se pueden enviar respuestas en este momento.',
    });
  }
  const oyentes = new Set();
  const solicitudes = new Map();

  function actualizar(accion) {
    const siguiente = reducirSecuencia(estado, accion);
    if (siguiente !== estado) {
      estado = siguiente;
      for (const notificar of oyentes) notificar();
    }
    return estado;
  }

  function verificarTiempo() {
    if (ahora() >= tiempo.vencimientoLocalMs) actualizar({ tipo: 'vencer' });
    return estado;
  }

  return {
    obtenerEstado: () => estado,
    verificarTiempo,
    suscribir(notificar) {
      oyentes.add(notificar);
      return () => oyentes.delete(notificar);
    },
    seleccionar: (id) => actualizar({ tipo: 'seleccionar', id }),
    siguiente: () => actualizar({ tipo: 'siguiente' }),
    enviar() {
      const pregunta = obtenerPreguntaActual(estado);
      if (solicitudes.has(pregunta?.id)) return solicitudes.get(pregunta.id);
      if (estado.fase !== 'pregunta' || estado.seleccionId === null) return Promise.resolve(estado);

      const intentoId = estado.intento.intentoId;
      const cuerpo = Object.freeze({
        preguntaId: pregunta.id,
        opcionSeleccionadaId: estado.seleccionId,
      });
      // Registrar antes de notificar: doble pulsación y callbacks sincrónicos comparten solicitud.
      const solicitud = Promise.resolve()
        .then(() => responder(intentoId, cuerpo))
        .then((payload) => actualizar({ tipo: 'confirmar', payload }))
        .catch((error) => actualizar({ tipo: 'fallo', mensaje: mensajeErrorEnvio(error) }));
      solicitudes.set(pregunta.id, solicitud);
      actualizar({ tipo: 'enviar' });
      return solicitud;
    },
  };
}
