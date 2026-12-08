import { useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import {
  EducationCard,
  EducationHero,
  EducationScreen,
} from '../../../shared/components/EducationLayout';

const sinResultados = Object.freeze({ fase: 'sin-resultados', resultado: null });

/** Vista de Q-17; recibe únicamente un modelo oficial validado y acciones del flujo. */
export function VistaResultadosCuestionario({
  estado = sinResultados,
  onFinalizar,
  onVolver,
  onConsultar,
  onSalir,
}) {
  const { resultado } = estado;
  const ocupado =
    estado.consultando || ['finalizando', 'actualizando-leccion'].includes(estado.fase);
  const finalizacionDeshabilitada =
    ocupado || estado.finalizacionIniciada || typeof onFinalizar !== 'function';
  const regresoDeshabilitado =
    ocupado ||
    !estado.finalizacionIniciada ||
    estado.fase === 'regresado' ||
    typeof onVolver !== 'function';

  return (
    <EducationScreen>
      <EducationHero
        eyebrow="Cuestionario de Química"
        title="Resultados del cuestionario"
        description="Consulta los aciertos y la calificación informados por el servidor."
      />
      {estado.vencido ? (
        <Text accessibilityRole="alert" style={styles.error}>
          El tiempo del cuestionario ha terminado.{' '}
          {estado.finalizacionIniciada
            ? 'Puedes consultar el historial. No se enviará otra finalización.'
            : 'Puedes consultar el historial o finalizar este intento una sola vez.'}
        </Text>
      ) : null}

      {ocupado ? (
        <View style={styles.status} accessibilityState={{ busy: true }}>
          <ActivityIndicator color={brandColors.primary} accessibilityLabel="Procesando" />
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            {estado.consultando
              ? 'Consultando el historial oficial…'
              : estado.fase === 'finalizando'
                ? 'Finalizando cuestionario...'
                : 'Actualizando el estado de la lección…'}
          </Text>
        </View>
      ) : null}

      {estado.errorConsulta || estado.avisoConsulta ? (
        <Text accessibilityRole="alert" style={styles.body}>
          {estado.errorConsulta || estado.avisoConsulta}
        </Text>
      ) : null}
      {estado.fase !== 'finalizando' && !resultado && estado.puedeConsultar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Consultar resultado oficial"
          accessibilityState={{ disabled: Boolean(ocupado) }}
          disabled={Boolean(ocupado)}
          onPress={onConsultar}
          style={[styles.button, ocupado && styles.disabled]}
        >
          <Text style={styles.buttonText}>Consultar resultado oficial</Text>
        </Pressable>
      ) : null}
      {(estado.vencido || estado.error || estado.errorRegreso) && typeof onSalir === 'function' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Salir del cuestionario"
          onPress={onSalir}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Salir del cuestionario</Text>
        </Pressable>
      ) : null}

      {estado.error ? (
        <EducationCard>
          <Text accessibilityRole="alert" style={styles.error}>
            {estado.error}
          </Text>
          <Text style={styles.body}>
            No se enviará otra finalización de este intento. Consulta la lección antes de continuar.
          </Text>
        </EducationCard>
      ) : null}

      {resultado ? (
        <>
          <EducationCard>
            <Text style={styles.label}>Puntaje obtenido (calificación oficial)</Text>
            <Text style={styles.score}>{resultado.puntajeTexto}</Text>
            <Text style={styles.label}>Respuestas correctas</Text>
            <Text style={styles.score}>{resultado.aciertosTexto}</Text>
            <Text
              accessibilityRole="header"
              style={[styles.approval, !resultado.aprobado && styles.error]}
            >
              {resultado.estadoTexto}
            </Text>
            <Text style={styles.body}>
              {resultado.aprobado
                ? 'El resultado oficial indica que aprobaste este intento.'
                : 'El resultado oficial indica que no aprobaste este intento. Revisa las respuestas para seguir aprendiendo.'}
            </Text>
            {resultado.totalPreguntas === 5 ? (
              <Text style={styles.body}>
                Regla de aprobación: al menos 4 respuestas correctas de 5.
              </Text>
            ) : null}
            {resultado.advertencia ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {resultado.advertencia}
              </Text>
            ) : null}
          </EducationCard>

          {resultado.retroalimentacion.length === 0 ? (
            <Text style={styles.body}>No se recibió el detalle de respuestas de este intento.</Text>
          ) : (
            resultado.retroalimentacion.map((respuesta) => (
              <EducationCard key={respuesta.preguntaId}>
                <Text style={styles.label}>{respuesta.enunciado}</Text>
                <Text style={styles.body}>{respuesta.acerto ? 'Correcta' : 'Incorrecta'}</Text>
                {respuesta.opcionSeleccionadaTexto ? (
                  <Text style={styles.body}>Tu respuesta: {respuesta.opcionSeleccionadaTexto}</Text>
                ) : null}
                <Text style={styles.body}>Respuesta correcta: {respuesta.opcionCorrectaTexto}</Text>
                {respuesta.solucion ? <Text style={styles.body}>{respuesta.solucion}</Text> : null}
              </EducationCard>
            ))
          )}
        </>
      ) : !ocupado && !estado.error ? (
        <EducationCard>
          <Text accessibilityRole="header" style={styles.label}>
            No hay resultados disponibles
          </Text>
          <Text style={styles.body}>
            {estado.fase === 'listo' && estado.vencido
              ? 'Finaliza el intento para consultar tus resultados oficiales.'
              : 'Los resultados estarán disponibles cuando se complete un intento.'}
          </Text>
        </EducationCard>
      ) : null}

      {estado.vencido && ['listo', 'finalizando'].includes(estado.fase) && !resultado ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Finalizar cuestionario"
          accessibilityState={{ disabled: Boolean(finalizacionDeshabilitada), busy: ocupado }}
          disabled={Boolean(finalizacionDeshabilitada)}
          onPress={onFinalizar}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.pressed,
            finalizacionDeshabilitada && styles.disabled,
          ]}
        >
          <Text style={styles.buttonText}>Finalizar cuestionario</Text>
        </Pressable>
      ) : null}

      {estado.errorRegreso ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {estado.errorRegreso} No se pudo actualizar la lección. Puedes reintentar esta consulta.
        </Text>
      ) : null}
      {estado.fase !== 'finalizando' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver a la lección"
          accessibilityState={{ disabled: regresoDeshabilitado, busy: ocupado }}
          disabled={regresoDeshabilitado}
          onPress={onVolver}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.pressed,
            regresoDeshabilitado && styles.disabled,
          ]}
        >
          <Text style={styles.buttonText}>Volver a la lección</Text>
        </Pressable>
      ) : null}
    </EducationScreen>
  );
}

function ResultadosConFlujo({ flujo, onVolver, onSalir }) {
  const estado = useSyncExternalStore(flujo.suscribir, flujo.obtenerEstado, flujo.obtenerEstado);
  return (
    <VistaResultadosCuestionario
      estado={estado}
      onFinalizar={() => void flujo.finalizar()}
      onConsultar={() => void flujo.consultarResultadoOficial()}
      onSalir={onSalir}
      onVolver={
        typeof onVolver === 'function' ? () => void flujo.volverALeccion(onVolver) : undefined
      }
    />
  );
}

// Q-16 suministra una instancia estable.
// No se crean ni se finalizan intentos al montar esta pantalla.
export default function ResultadosCuestionarioScreen({ flujo, onVolver, onSalir }) {
  return flujo ? (
    <ResultadosConFlujo flujo={flujo} onVolver={onVolver} onSalir={onSalir} />
  ) : (
    <VistaResultadosCuestionario />
  );
}

const styles = StyleSheet.create({
  status: { alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  label: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  body: { color: brandColors.text, fontSize: typography.body, lineHeight: 24 },
  score: { color: brandColors.primary, fontSize: 30, fontWeight: '800' },
  approval: { color: brandColors.primary, fontSize: typography.title, fontWeight: '700' },
  error: { color: brandColors.errorText, fontSize: typography.body, lineHeight: 24 },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.primary,
  },
  buttonText: { color: brandColors.surface, fontSize: typography.body, fontWeight: '700' },
  pressed: { backgroundColor: brandColors.pressed },
  disabled: { backgroundColor: brandColors.disabled },
});
