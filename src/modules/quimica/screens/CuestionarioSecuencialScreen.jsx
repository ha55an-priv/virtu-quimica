import { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import { EducationCard, EducationScreen } from '../../../shared/components/EducationLayout';
import RetroalimentacionRespuesta from '../components/RetroalimentacionRespuesta';
import { obtenerPreguntaActual } from '../services/secuenciaCuestionario';
import { vigilarTiempoIntento } from '../services/tiempoIntento';
import ResultadosCuestionarioScreen from './ResultadosCuestionarioScreen';

const sinIntento = Object.freeze({ fase: 'vacio', intento: null, confirmadas: 0 });

export function VistaCuestionarioSecuencial({
  estado = sinIntento,
  onSeleccionar,
  onEnviar,
  onSiguiente,
  onRecuperar,
  onSalir,
}) {
  const pregunta = obtenerPreguntaActual(estado);
  const seleccionBloqueada = estado.fase !== 'pregunta' || typeof onSeleccionar !== 'function';
  const envioBloqueado =
    estado.fase !== 'pregunta' || estado.seleccionId === null || typeof onEnviar !== 'function';

  return (
    <EducationScreen>
      <Text accessibilityRole="header" style={styles.title}>
        Cuestionario de Química
      </Text>
      {estado.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {estado.error}
        </Text>
      ) : null}
      {estado.fase === 'enviando' ? (
        <View accessibilityState={{ busy: true }} style={styles.status}>
          <ActivityIndicator color={brandColors.primary} accessibilityLabel="Enviando respuesta" />
          <Text style={styles.body}>Enviando respuesta…</Text>
        </View>
      ) : null}
      {estado.fase === 'incierto' ? (
        <Text style={styles.body}>
          No se pudo verificar el envío. La pregunta permanece bloqueada; no vuelvas a enviarla.
        </Text>
      ) : null}
      {estado.fase === 'vencido' ? (
        <EducationCard>
          <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.error}>
            El tiempo del cuestionario ha terminado.
          </Text>
          <Text style={styles.body}>
            Las respuestas están bloqueadas. El servidor determina el resultado oficial.
          </Text>
          {estado.envioPendiente ? (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Hay un envío pendiente de confirmación. No se reenviará. Puedes esperar o salir.
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver estado o resultados"
            accessibilityState={{
              disabled: estado.envioPendiente || typeof onRecuperar !== 'function',
            }}
            disabled={estado.envioPendiente || typeof onRecuperar !== 'function'}
            onPress={onRecuperar}
            style={[styles.button, estado.envioPendiente && styles.disabled]}
          >
            <Text style={styles.buttonText}>Ver estado o resultados</Text>
          </Pressable>
        </EducationCard>
      ) : null}
      {['vencido', 'incierto'].includes(estado.fase) && typeof onSalir === 'function' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir del cuestionario"
          onPress={onSalir}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Salir del cuestionario</Text>
        </Pressable>
      ) : null}

      {pregunta && estado.fase !== 'completado' ? (
        <>
          <Text style={styles.label}>
            Pregunta {estado.indice + 1} de {estado.intento.totalPreguntas}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Respuestas confirmadas"
            accessibilityValue={{
              min: 0,
              max: estado.intento.totalPreguntas,
              now: estado.confirmadas,
            }}
          >
            <Text style={styles.body}>
              Respuestas confirmadas: {estado.confirmadas}/{estado.intento.totalPreguntas}
            </Text>
          </View>
          <EducationCard>
            <Text accessibilityRole="header" style={styles.label}>
              {pregunta.enunciado}
            </Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Alternativas">
              {pregunta.opciones.map((opcion) => {
                const elegida = estado.seleccionId === opcion.id;
                return (
                  <Pressable
                    key={opcion.id}
                    accessibilityRole="radio"
                    accessibilityLabel={opcion.texto}
                    accessibilityState={{ checked: elegida, disabled: seleccionBloqueada }}
                    disabled={seleccionBloqueada}
                    onPress={() => onSeleccionar(opcion.id)}
                    style={[styles.option, elegida && styles.selected]}
                  >
                    <Text style={styles.body}>
                      {elegida ? '● ' : '○ '}
                      {opcion.texto}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </EducationCard>
          {['pregunta', 'enviando'].includes(estado.fase) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar respuesta"
              accessibilityState={{ disabled: envioBloqueado, busy: estado.fase === 'enviando' }}
              disabled={envioBloqueado}
              onPress={onEnviar}
              style={[styles.button, envioBloqueado && styles.disabled]}
            >
              <Text style={styles.buttonText}>Enviar respuesta</Text>
            </Pressable>
          ) : null}
          {estado.fase === 'confirmada' ? (
            <>
              <RetroalimentacionRespuesta confirmacion={estado.confirmacion} pregunta={pregunta} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={estado.indice === 4 ? 'Ver resultados' : 'Siguiente'}
                disabled={typeof onSiguiente !== 'function'}
                onPress={onSiguiente}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  {estado.indice === 4 ? 'Ver resultados' : 'Siguiente'}
                </Text>
              </Pressable>
            </>
          ) : null}
        </>
      ) : estado.fase === 'completado' ? (
        <Text style={styles.body}>Las cinco respuestas están confirmadas.</Text>
      ) : !estado.error ? (
        <Text style={styles.body}>No hay un intento de cuestionario disponible.</Text>
      ) : null}
    </EducationScreen>
  );
}

function CuestionarioConFlujo({ flujo, onVolver, onSalir }) {
  const estado = useSyncExternalStore(flujo.suscribir, flujo.obtenerEstado, flujo.obtenerEstado);
  useEffect(() => vigilarTiempoIntento(flujo, AppState), [flujo]);
  const resultados = ['completado', 'recuperacion'].includes(estado.fase)
    ? flujo.obtenerFlujoResultados?.()
    : null;
  if (resultados)
    return (
      <ResultadosCuestionarioScreen flujo={resultados} onVolver={onVolver} onSalir={onSalir} />
    );
  return (
    <VistaCuestionarioSecuencial
      estado={estado}
      onSeleccionar={flujo.seleccionar}
      onEnviar={() => void flujo.enviar()}
      onSiguiente={flujo.siguiente}
      onRecuperar={flujo.abrirRecuperacion}
      onSalir={onSalir}
    />
  );
}

export default function CuestionarioSecuencialScreen({ flujo, onVolver, onSalir }) {
  return flujo ? (
    <CuestionarioConFlujo flujo={flujo} onVolver={onVolver} onSalir={onSalir} />
  ) : (
    <VistaCuestionarioSecuencial />
  );
}

const styles = StyleSheet.create({
  title: { color: brandColors.primary, fontSize: typography.title, fontWeight: '800' },
  label: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  body: { color: brandColors.text, fontSize: typography.body, lineHeight: 24 },
  error: { color: brandColors.errorText, fontSize: typography.body, lineHeight: 24 },
  status: { gap: spacing.sm, alignItems: 'center' },
  option: {
    minHeight: 48,
    padding: spacing.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: brandColors.border,
    borderRadius: brandRadius.control,
  },
  selected: { borderColor: brandColors.primary, backgroundColor: brandColors.accentSurface },
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: brandColors.primary,
    borderRadius: brandRadius.control,
  },
  disabled: { backgroundColor: brandColors.disabled },
  buttonText: { color: brandColors.surface, fontSize: typography.body, fontWeight: '700' },
});
