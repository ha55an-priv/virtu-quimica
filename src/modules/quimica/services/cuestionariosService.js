import { httpClient } from '../../../shared/services/httpClient.js';
import { validarIdAcademico } from './identificadorAcademico.js';
import {
  datosConfirmacion,
  errorContratoSecuencia,
  validarIntentoSecuencial,
} from './secuenciaCuestionario.js';

export function crearServicioCuestionarios(cliente = httpClient) {
  return {
    async iniciarCuestionario(cuestionarioId, { leccionId } = {}) {
      const id = validarIdAcademico(cuestionarioId);
      const leccionEsperada = leccionId === undefined ? null : validarIdAcademico(leccionId);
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
