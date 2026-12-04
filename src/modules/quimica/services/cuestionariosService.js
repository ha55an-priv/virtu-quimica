import { httpClient } from '../../../shared/services/httpClient.js';
import { validarIdAcademico } from './identificadorAcademico.js';
import {
  datosConfirmacion,
  errorContratoSecuencia,
  validarIntentoSecuencial,
} from './secuenciaCuestionario.js';

export const INICIO_NO_ENVIADO = 'Q15_INICIO_NO_ENVIADO';

const iniciosPorSesion = new WeakMap();
const inicioListo = Object.freeze({ fase: 'listo' });

export function obtenerControlInicio(perfilSesion, idLeccion) {
  let lecciones = iniciosPorSesion.get(perfilSesion);
  if (!lecciones) {
    lecciones = new Map();
    iniciosPorSesion.set(perfilSesion, lecciones);
  }

  const id = String(idLeccion);
  if (!lecciones.has(id)) lecciones.set(id, crearControlInicio());
  return lecciones.get(id);
}

export function crearControlInicio() {
  let estado = inicioListo;
  const oyentes = new Set();
  return {
    obtenerEstado: () => estado,
    suscribir(notificar) {
      oyentes.add(notificar);
      return () => oyentes.delete(notificar);
    },
    actualizar(siguiente) {
      estado = siguiente;
      for (const notificar of oyentes) notificar();
    },
  };
}

export function crearServicioCuestionarios(cliente = httpClient) {
  return {
    async iniciarCuestionario(cuestionarioId, { leccionId, antesDeEnviar } = {}) {
      const id = validarIdAcademico(cuestionarioId);
      const leccionEsperada = leccionId === undefined ? null : validarIdAcademico(leccionId);
      if (leccionEsperada !== null) {
        // Si falla esta lectura, el POST todavía no se ha ejecutado.
        try {
          await cliente.get(`/lecciones/${leccionEsperada}`, {
            headers: { 'Cache-Control': 'no-cache' },
          });
        } catch (cause) {
          throw Object.assign(
            new Error('No se pudo verificar la conexión con la lección.', { cause }),
            {
              code: INICIO_NO_ENVIADO,
            },
          );
        }
      }
      antesDeEnviar?.();
      const { data } = await cliente.post(`/cuestionarios/${id}/iniciar`);
      const intento = validarIntentoSecuencial(data);
      if (leccionEsperada !== null && String(intento.leccionId) !== leccionEsperada) {
        throw errorContratoSecuencia('El intento recibido corresponde a otra lección.');
      }
      return data;
    },

    async responder(intentoId, { preguntaId, opcionSeleccionadaId } = {}) {
      const id = validarIdAcademico(intentoId);
      const cuerpo = {
        preguntaId: Number(validarIdAcademico(preguntaId)),
        opcionSeleccionadaId: Number(validarIdAcademico(opcionSeleccionadaId)),
      };
      const { data } = await cliente.post(`/intentos/${id}/responder`, cuerpo);
      datosConfirmacion(data, cuerpo.preguntaId);
      return data;
    },
  };
}

export const { iniciarCuestionario, responder } = crearServicioCuestionarios();
