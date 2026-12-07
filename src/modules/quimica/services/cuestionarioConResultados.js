import { responder as responderCuestionario } from './cuestionariosService.js';
import { crearFlujoCuestionarioSecuencial } from './flujoCuestionarioSecuencial.js';
import { crearFlujoResultadosCuestionario } from './flujoResultadosCuestionario.js';
import { consultarResultadoHistorico } from './resultadosCuestionarioService.js';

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
  const flujo = {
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

  // Antes de los suscriptores de la UI: Q-17 ya está finalizando cuando se muestra.
  // Solo el cierre normal tras «Ver resultados»; recuperación conserva su acción explícita.
  secuencia.suscribir(() => {
    const estado = secuencia.obtenerEstado();
    if (estado.fase === 'completado' && estado.confirmadas === 5) {
      void flujo.obtenerFlujoResultados().finalizar();
    }
  });

  return flujo;
}
