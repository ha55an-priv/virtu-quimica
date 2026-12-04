import { httpClient } from '../../../shared/services/httpClient';
import { mapearProgresoGlobal, mensajeErrorProgresoGlobal } from './progresoEstudiante';

/**
 * Inyección del transporte solo para pruebas; producción usa el cliente autenticado central.
 * `GET /estudiantes/progreso` no recibe cuerpo y calcula todo en el servidor.
 */
export function crearServicioProgresoEstudiante(cliente = httpClient) {
  return {
    async consultarProgresoGlobal({ signal } = {}) {
      const respuesta = await cliente.get('/estudiantes/progreso', { signal });
      return mapearProgresoGlobal(respuesta.data);
    },
  };
}

export const { consultarProgresoGlobal } = crearServicioProgresoEstudiante();

export { mensajeErrorProgresoGlobal };
