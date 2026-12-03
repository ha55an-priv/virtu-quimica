import { responder as responderCuestionario } from './cuestionariosService.js';
import { crearFlujoCuestionarioSecuencial } from './flujoCuestionarioSecuencial.js';
import { crearFlujoResultadosCuestionario } from './flujoResultadosCuestionario.js';

/** Q-16 posee una única instancia de Q-17 durante toda la vida del intento. */
export function crearCuestionarioConResultados({
  intento,
  responder = responderCuestionario,
  finalizar,
  consultarLeccion,
}) {
  const secuencia = crearFlujoCuestionarioSecuencial({ intento, responder });
  let resultados = null;
  return {
    ...secuencia,
    obtenerFlujoResultados() {
      const estado = secuencia.obtenerEstado();
      if (estado.fase !== 'completado' || estado.confirmadas !== 5) return null;
      if (!resultados) {
        resultados = crearFlujoResultadosCuestionario({
          intentoId: estado.intento.intentoId,
          leccionId: estado.intento.leccionId,
          finalizar,
          consultarLeccion,
        });
      }
      return resultados;
    },
  };
}