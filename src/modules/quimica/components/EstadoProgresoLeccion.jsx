import { StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { estadoDeLeccion, textoEstadoLeccion } from '../services/progresoLeccion';

/**
 * Insignia de solo lectura. Muestra el estado que informó el backend y no calcula avance.
 */
export default function EstadoProgresoLeccion({ leccion }) {
  const texto = textoEstadoLeccion(leccion);
  if (!texto) return null;

  const estudiada = estadoDeLeccion(leccion) === 'ESTUDIADO';
  return (
    <View
      accessibilityLabel={`Estado de la lección: ${texto}`}
      style={[styles.badge, estudiada ? styles.estudiada : styles.pendiente]}
    >
      <Text style={[styles.texto, estudiada ? styles.textoEstudiada : styles.textoPendiente]}>
        {texto}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: brandRadius.control,
    borderWidth: 1,
  },
  estudiada: {
    backgroundColor: brandColors.accentSurface,
    borderColor: brandColors.secondary,
  },
  pendiente: {
    backgroundColor: brandColors.surface,
    borderColor: brandColors.border,
  },
  texto: { fontSize: 13, fontWeight: '700' },
  textoEstudiada: { color: brandColors.primary },
  textoPendiente: { color: brandColors.muted },
});
