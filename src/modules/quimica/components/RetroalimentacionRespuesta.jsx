import { StyleSheet, Text } from 'react-native';

import { brandColors } from '../../../config/brandTheme';
import { typography } from '../../../config/theme';
import { EducationCard } from '../../../shared/components/EducationLayout';

/** Solo renderizar después de confirmar; nunca deduce la corrección desde la selección. */
export default function RetroalimentacionRespuesta({ confirmacion, pregunta }) {
  if (!confirmacion || confirmacion.preguntaId !== pregunta?.id) return null;
  const correcta = pregunta.opciones.find((opcion) => opcion.id === confirmacion.opcionCorrectaId);
  return (
    <EducationCard>
      <Text accessibilityLiveRegion="polite" style={styles.title}>
        {confirmacion.esCorrecta === true
          ? 'Respuesta correcta'
          : confirmacion.esCorrecta === false
            ? 'Respuesta incorrecta'
            : 'Respuesta confirmada'}
      </Text>
      {correcta ? <Text style={styles.body}>Opción correcta: {correcta.texto}</Text> : null}
      {confirmacion.explicacion ? (
        <Text style={styles.body}>{confirmacion.explicacion}</Text>
      ) : null}
    </EducationCard>
  );
}

const styles = StyleSheet.create({
  title: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  body: { color: brandColors.text, fontSize: typography.body, lineHeight: 24 },
});
