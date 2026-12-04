import { errorContratoResultados, presentarResultadoCuestionario } from './resultadoCuestionario.js';
import {
  consultarEstadoLeccion,
  finalizarIntento,
  mensajeErrorResultados,
} from './resultadosCuestionarioService.js';

/**
 * Una instancia por intento, conservada por Q-16 hasta salir del flujo.
 * No persiste datos ni crea intentos. Nunca reintenta el POST automáticamente.
 */
export function crearFlujoResultadosCuestionario({
  intentoId,
  leccionId,
  resultadoInicial = null,
  intentoYaFinalizado = false,
  finalizar = finalizarIntento,
  consultarLeccion = consultarEstadoLeccion,
  consultarResultado,
  vencido = false,
}) {
  if (
    !Number.isSafeInteger(intentoId) ||
    intentoId <= 0 ||
    !Number.isSafeInteger(leccionId) ||
    leccionId <= 0
  ) {
    throw new TypeError(
      'El flujo requiere los identificadores numéricos del intento y la lección.',
    );
  }
  const oyentes = new Set();
  let promesaFinalizacion = null;
  let promesaRegreso = null;
  let promesaConsulta = null;
  let estado = Object.freeze({
    fase: intentoYaFinalizado ? 'sin-resultados' : 'listo',
    resultado: null,
    error: null,
    errorRegreso: null,
    leccionActualizada: null,
    finalizacionIniciada: intentoYaFinalizado,
    vencido,
    puedeConsultar: typeof consultarResultado === 'function',
    consultando: false,
    avisoConsulta: null,
    errorConsulta: null,
  });

  function actualizar(cambios) {
    estado = Object.freeze({ ...estado, ...cambios });
    for (const notificar of oyentes) notificar();
    return estado;
  }

  function prepararResultado(resultado) {
    if (resultado?.intentoId !== intentoId) throw errorContratoResultados();
    return presentarResultadoCuestionario(resultado);
  }

  if (resultadoInicial !== null) {
    try {
      actualizar({
        fase: 'resultado',
        resultado: prepararResultado(resultadoInicial),
        finalizacionIniciada: true,
      });
    } catch (error) {
      actualizar({
        fase: 'error',
        error: mensajeErrorResultados(error),
        finalizacionIniciada: true,
      });
    }
  }

  return {
    obtenerEstado: () => estado,
    suscribir(notificar) {
      oyentes.add(notificar);
      return () => oyentes.delete(notificar);
    },
    finalizar() {
      if (promesaFinalizacion) return promesaFinalizacion;
      if (estado.finalizacionIniciada || estado.consultando || estado.fase !== 'listo')
        return Promise.resolve(estado);

      // Guardar la promesa antes de notificar: protege también de llamadas sincrónicas repetidas.
      promesaFinalizacion = Promise.resolve()
        .then(() => finalizar(intentoId))
        .then((resultado) =>
          actualizar({ fase: 'resultado', resultado: prepararResultado(resultado), error: null }),
        )
        .catch((error) => actualizar({ fase: 'error', error: mensajeErrorResultados(error) }));
      actualizar({ fase: 'finalizando', finalizacionIniciada: true, error: null });
      return promesaFinalizacion;
    },
    consultarResultadoOficial() {
      if (promesaConsulta) return promesaConsulta;
      if (
        !estado.puedeConsultar ||
        ['finalizando', 'actualizando-leccion', 'regresado'].includes(estado.fase)
      )
        return Promise.resolve(estado);
      promesaConsulta = Promise.resolve()
        .then(() => consultarResultado())
        .then((resultado) =>
          resultado === null
            ? actualizar({
                consultando: false,
                avisoConsulta:
                  'El historial todavía no ofrece un resultado de este intento. Esto no confirma su estado remoto.',
              })
            : actualizar({
                fase: 'resultado',
                resultado: prepararResultado(resultado),
                finalizacionIniciada: true,
                consultando: false,
                error: null,
              }),
        )
        .catch((error) =>
          actualizar({ consultando: false, errorConsulta: mensajeErrorResultados(error) }),
        )
        .finally(() => {
          promesaConsulta = null;
        });
      actualizar({ consultando: true, avisoConsulta: null, errorConsulta: null });
      return promesaConsulta;
    },
    volverALeccion(onVolver) {
      if (promesaRegreso) return promesaRegreso;
      if (
        !estado.finalizacionIniciada ||
        estado.consultando ||
        estado.fase === 'finalizando' ||
        estado.fase === 'regresado' ||
        typeof onVolver !== 'function'
      ) {
        return Promise.resolve(estado);
      }

      promesaRegreso = Promise.resolve()
        .then(async () => {
          const leccion = await consultarLeccion(leccionId);
          if (
            leccion?.id !== leccionId ||
            !['PENDIENTE', 'ESTUDIADO'].includes(leccion.estadoEstudiante)
          ) {
            throw errorContratoResultados();
          }
          // El padre debe aplicar esta respuesta fresca antes de regresar al detalle.
          await onVolver(leccion);
          return actualizar({ fase: 'regresado', leccionActualizada: leccion });
        })
        .catch((error) =>
          actualizar({
            fase: estado.resultado ? 'resultado' : 'error',
            errorRegreso: mensajeErrorResultados(error),
          }),
        )
        .finally(() => {
          promesaRegreso = null;
        });
      actualizar({ fase: 'actualizando-leccion', leccionActualizada: null, errorRegreso: null });
      return promesaRegreso;
    },
  };
}
