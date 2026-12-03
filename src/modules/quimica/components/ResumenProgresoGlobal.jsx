import { StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import { formatearPorcentajeGlobal, textoProgresoGlobal } from '../services/progresoEstudiante';

/**
 * Resumen de solo lectura. Muestra el porcentaje y los totales que calculó el backend;
 * no deriva avance desde las unidades visibles de Química.
 */
export default function ResumenProgresoGlobal({ progreso }) {
  if (!progreso) return null;

  const porcentaje = formatearPorcentajeGlobal(progreso.porcentajeGlobal);
  if (porcentaje === null) return null;

  return (
    <View style={styles.card} accessibilityLabel={`Progreso global: ${porcentaje} por ciento`}>
      <View style={styles.encabezado}>
        <Text style={styles.titulo}>Tu progreso global</Text>
        <Text style={styles.porcentaje}>{porcentaje}%</Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Porcentaje global de avance"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: progreso.porcentajeGlobal,
          text: `${porcentaje}%`,
        }}
        style={styles.pista}
      >
        <View style={[styles.barra, { width: `${progreso.porcentajeGlobal}%` }]} />
      </View>
      <Text style={styles.detalle}>{textoProgresoGlobal(progreso)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    borderRadius: brandRadius.card,
    backgroundColor: brandColors.surface,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: brandColors.border,
  },
  encabezado: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  titulo: { color: brandColors.primary, fontSize: 16, fontWeight: '700' },
  porcentaje: { color: brandColors.secondary, fontSize: 22, fontWeight: '800' },
  pista: {
    height: 10,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.background,
    overflow: 'hidden',
  },
  barra: { height: '100%', backgroundColor: brandColors.secondary },
  detalle: { color: brandColors.muted, fontSize: typography.body },
});
