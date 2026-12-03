import { responder as responderCuestionario } from './cuestionariosService';
import { crearFlujoCuestionarioSecuencial } from './flujoCuestionarioSecuencial';
import { crearFlujoResultadosCuestionario } from './flujoResultadosCuestionario';

/** Q-16 posee una única instancia de Q-17 durante toda la vida del intento. */
export function crearCuestionarioConResultados({
  intento,
  responder = responderCuestionario,
  finalizar,
  consultarLeccion,
  ahora,
  referenciaLocalMs,
}) {
  const secuencia = crearFlujoCuestionarioSecuencial({
    intento,
    responder,
    ahora,
    referenciaLocalMs,
  });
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
