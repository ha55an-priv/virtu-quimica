import {
  crearEstadoSecuencia,
  obtenerPreguntaActual,
  reducirSecuencia,
} from './secuenciaCuestionario.js';
import { crearReferenciaTiempo } from './tiempoIntento.js';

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
  estado = Object.freeze({ ...estado, tiempo, segundosRestantes: null });
  if (estado.intento && typeof responder !== 'function') {
    estado = Object.freeze({
      ...estado,
      fase: 'error',
      error: 'No se pueden enviar respuestas en este momento.',
    });
  }
  const oyentes = new Set();
  const solicitudes = new Map();
  const envioOmitido = Symbol('envio-omitido-localmente');

  function publicar(siguiente) {
    if (siguiente !== estado) {
      estado = siguiente;
      for (const notificar of oyentes) notificar();
    }
    return estado;
  }

  function actualizar(accion) {
    return publicar(reducirSecuencia(estado, accion));
  }

  function verificarTiempo() {
    if (estado.fase === 'completado' || estado.fase === 'recuperacion') return estado;

    const restanteMs = tiempo.vencimientoLocalMs - ahora();
    const siguiente = restanteMs <= 0 ? reducirSecuencia(estado, { tipo: 'vencer' }) : estado;
    if (tiempo.origen !== 'backend' || !siguiente.intento) return publicar(siguiente);

    const segundosRestantes =
      siguiente.fase === 'vencido' ? 0 : Math.max(0, Math.ceil(restanteMs / 1000));
    return publicar(
      segundosRestantes === siguiente.segundosRestantes
        ? siguiente
        : Object.freeze({ ...siguiente, segundosRestantes }),
    );
  }

  verificarTiempo();

  return {
    obtenerEstado: () => estado,
    verificarTiempo,
    abrirRecuperacion() {
      verificarTiempo();
      return actualizar({ tipo: 'abrir-recuperacion' });
    },
    suscribir(notificar) {
      oyentes.add(notificar);
      return () => oyentes.delete(notificar);
    },
    seleccionar(id) {
      verificarTiempo();
      return actualizar({ tipo: 'seleccionar', id });
    },
    siguiente() {
      verificarTiempo();
      return actualizar({ tipo: 'siguiente' });
    },
    enviar() {
      verificarTiempo();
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
        .then(() => {
          verificarTiempo();
          // La microtarea puede ejecutarse después del vencimiento, antes del POST.
          if (estado.fase === 'vencido') return envioOmitido;
          return responder(intentoId, cuerpo);
        })
        .then((payload) => {
          verificarTiempo();
          return actualizar(
            payload === envioOmitido
              ? { tipo: 'cancelar-envio-local' }
              : { tipo: 'confirmar', payload },
          );
        })
        .catch((error) => {
          verificarTiempo();
          return actualizar({ tipo: 'fallo', mensaje: mensajeErrorEnvio(error) });
        });
      solicitudes.set(pregunta.id, solicitud);
      actualizar({ tipo: 'enviar' });
      return solicitud;
    },
  };
}
