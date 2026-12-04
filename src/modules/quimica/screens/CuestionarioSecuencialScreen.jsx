import { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import { EducationCard, EducationScreen } from '../../../shared/components/EducationLayout';
import RetroalimentacionRespuesta from '../components/RetroalimentacionRespuesta';
import { obtenerPreguntaActual } from '../services/secuenciaCuestionario.js';
import { vigilarTiempoIntento } from '../services/tiempoIntento.js';
import ResultadosCuestionarioScreen from './ResultadosCuestionarioScreen.jsx';

const sinIntento = Object.freeze({ fase: 'vacio', intento: null, confirmadas: 0 });

function TiempoRestante({ segundos }) {
  if (segundos == null) {
    return <Text style={styles.tiempoNoDisponible}>Tiempo restante no disponible</Text>;
  }

  const minutos = String(Math.floor(segundos / 60)).padStart(2, '0');
  const segundosDelMinuto = String(segundos % 60).padStart(2, '0');
  const tiempo = minutos + ':' + segundosDelMinuto;
  let color = brandColors.primary;
  if (segundos <= 30) color = brandColors.errorText;
  else if (segundos <= 60) color = '#9A4700';

  return (
    <View style={styles.relojFila} accessible accessibilityLabel={'Tiempo restante: ' + tiempo}>
      <View
        style={[styles.reloj, { borderColor: color }]}
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.manecillas, { borderColor: color }]} />
      </View>
      <View>
        <Text style={[styles.etiquetaTiempo, { color }]}>Tiempo restante</Text>
        <Text style={[styles.tiempo, { color }]}>{tiempo}</Text>
      </View>
    </View>
  );
}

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
  const puedeSalirEnIncierto = estado.fase === 'incierto' && typeof onSalir === 'function';

  const cabecera =
    estado.intento && estado.fase !== 'completado' ? (
      <View style={styles.cabeceraPregunta}>
        <Text style={styles.label}>
          Pregunta {estado.indice + 1} de {estado.intento.totalPreguntas}
        </Text>
        <TiempoRestante segundos={estado.segundosRestantes} />
      </View>
    ) : null;

  return (
    <EducationScreen fixedHeader={cabecera}>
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
        <View style={styles.recoveryBox}>
          <Text style={styles.body}>
            No se pudo verificar el envío. La pregunta permanece bloqueada; no vuelvas a enviarla.
          </Text>
          {puedeSalirEnIncierto ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Salir del cuestionario"
              onPress={onSalir}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.secondaryPressed]}
            >
              <Text style={styles.secondaryButtonText}>Salir del cuestionario</Text>
            </Pressable>
          ) : null}
        </View>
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
      {estado.fase === 'vencido' && typeof onSalir === 'function' ? (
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
    <VistaCuestionarioSecuencial onSalir={onSalir} />
  );
}

const styles = StyleSheet.create({
  title: { color: brandColors.primary, fontSize: typography.title, fontWeight: '800' },
  label: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  cabeceraPregunta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: brandColors.surface,
    borderColor: brandColors.border,
    borderWidth: 1,
    borderRadius: brandRadius.control,
    padding: spacing.sm,
  },
  relojFila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reloj: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manecillas: {
    width: 5,
    height: 6,
    borderLeftWidth: 1.5,
    borderBottomWidth: 1.5,
    transform: [{ translateX: 2 }, { translateY: -2 }],
  },
  etiquetaTiempo: { fontSize: 13, fontWeight: '600' },
  tiempo: { fontSize: typography.title, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tiempoNoDisponible: { color: brandColors.muted, fontSize: typography.body },
  body: { color: brandColors.text, fontSize: typography.body, lineHeight: 24 },
  error: { color: brandColors.errorText, fontSize: typography.body, lineHeight: 24 },
  status: { gap: spacing.sm, alignItems: 'center' },
  recoveryBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: brandColors.border,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.surface,
  },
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
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderWidth: 1,
    borderColor: brandColors.primary,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.accentSurface,
  },
  secondaryPressed: { opacity: 0.8 },
  secondaryButtonText: { color: brandColors.primary, fontSize: typography.body, fontWeight: '700' },
  disabled: { backgroundColor: brandColors.disabled },
  buttonText: { color: brandColors.surface, fontSize: typography.body, fontWeight: '700' },
});
