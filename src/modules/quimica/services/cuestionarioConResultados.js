import { responder as responderCuestionario } from './cuestionariosService';
import { crearFlujoCuestionarioSecuencial } from './flujoCuestionarioSecuencial';
import { crearFlujoResultadosCuestionario } from './flujoResultadosCuestionario';
import { consultarResultadoHistorico } from './resultadosCuestionarioService';

/** Q-16 posee una única instancia de Q-17 durante toda la vida del intento. */
export function crearCuestionarioConResultados({
  intento,
  responder = responderCuestionario,
  finalizar,
  consultarLeccion,
  ahora,
  referenciaLocalMs,
  cuestionarioId,
  consultarHistorial = consultarResultadoHistorico,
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
      if (
        estado.fase !== 'recuperacion' &&
        (estado.fase !== 'completado' || estado.confirmadas !== 5)
      )
        return null;
      if (!resultados) {
        resultados = crearFlujoResultadosCuestionario({
          intentoId: estado.intento.intentoId,
          leccionId: estado.intento.leccionId,
          finalizar,
          consultarLeccion,
          vencido: estado.fase === 'recuperacion',
          consultarResultado:
            cuestionarioId == null
              ? undefined
              : () =>
                  consultarHistorial(
                    cuestionarioId,
                    estado.intento.intentoId,
                    estado.intento.totalPreguntas,
                  ),
        });
      }
      return resultados;
    },
  };
}
