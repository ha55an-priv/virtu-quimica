import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brandColors, brandRadius, brandShadow } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import { EducationHero } from '../../../shared/components/EducationLayout';
import ChemistryIcon from '../components/ChemistryIcon';
import EstadoProgresoLeccion from '../components/EstadoProgresoLeccion';
import ResumenProgresoGlobal from '../components/ResumenProgresoGlobal';
import { mensajeErrorContenido } from '../services/contenidoMappers';
import { obtenerContenidoQuimica } from '../services/contenidosService';
import { mensajeErrorProgresoGlobal } from '../services/progresoEstudiante';
import { consultarProgresoGlobal } from '../services/progresoEstudianteService';
import {
  ROL_ESTUDIANTE,
  actualizarEstadoLeccionEnContenido,
  aplicarLeccionActualizada,
} from '../services/progresoLeccion';
import LeccionDetalleScreen from './LeccionDetalleScreen';

function UnidadCard({ unidad, onElegirLeccion }) {
  const total = unidad.totalLecciones ?? unidad.lecciones.length;
  const resumenLecciones = total === 1 ? '1 lección' : `${total} lecciones`;
  const sufijoUnidad =
    unidad.estadoUnidad === 'ESTUDIADO'
      ? ' · Unidad estudiada'
      : unidad.estadoUnidad === 'PENDIENTE'
        ? ' · Unidad pendiente'
        : '';
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <ChemistryIcon type="book" />
        <View style={styles.cardTitle}>
          <Text style={styles.unidadTitulo}>{unidad.titulo}</Text>
          <Text style={styles.meta}>
            {resumenLecciones}
            {sufijoUnidad}
          </Text>
        </View>
      </View>
      {unidad.descripcion ? <Text style={styles.descripcion}>{unidad.descripcion}</Text> : null}
      {unidad.lecciones.map((leccion) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Abrir lección: ${leccion.titulo}`}
          key={String(leccion.id ?? leccion.orden)}
          onPress={() => onElegirLeccion(leccion)}
          style={({ pressed }) => [styles.leccion, pressed && styles.leccionPressed]}
        >
          <Text style={styles.leccionOrden}>{leccion.orden ?? '—'}</Text>
          <View style={styles.leccionInfo}>
            <Text style={styles.leccionTitulo} numberOfLines={2}>
              {leccion.titulo}
            </Text>
            <EstadoProgresoLeccion leccion={leccion} />
          </View>
          <Text accessibilityElementsHidden style={styles.flecha}>
            ›
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Listado de unidades y lecciones desde GET /contenidos/quimica.
 *
 * - `cargarContenido`: inyectable para pruebas; por defecto usa el httpClient central.
 * - `onSelectLeccion(leccion)`: si se entrega, se invoca en vez de abrir el detalle local.
 *   Cuando Q-12 registre la ruta de detalle, se conecta así sin tocar este archivo:
 *   `onSelectLeccion={(leccion) => navigation.navigate('LeccionDetalle', { leccionId: leccion.id })}`
 */
export default function UnidadesLeccionesScreen({
  cargarContenido = obtenerContenidoQuimica,
  cargarProgreso = consultarProgresoGlobal,
  onSelectLeccion,
  rol,
  perfilSesion,
  leccionActualizada = null,
}) {
  const [contenido, setContenido] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [intentos, setIntentos] = useState(0);
  const [refrescoContenido, setRefrescoContenido] = useState(0);
  const [progreso, setProgreso] = useState(null);
  const [errorProgreso, setErrorProgreso] = useState(null);
  const [refrescoProgreso, setRefrescoProgreso] = useState(0);
  const [leccionSeleccionada, setLeccionSeleccionada] = useState(null);

  useEffect(() => {
    const control = new AbortController();
    let activo = true;

    cargarContenido({ signal: control.signal })
      .then((respuesta) => {
        if (activo) setContenido(respuesta);
      })
      .catch((fallo) => {
        if (activo && fallo?.name !== 'AbortError') setError(mensajeErrorContenido(fallo));
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
      control.abort();
    };
  }, [cargarContenido, intentos, refrescoContenido]);

  // `GET /estudiantes/progreso` es del estudiante autenticado; el docente no lo consulta.
  // Se refresca al marcar una lección o al volver de un cuestionario con Q-17.
  const firmaLeccionActualizada = leccionActualizada
    ? `${leccionActualizada.id}:${leccionActualizada.estadoEstudiante ?? ''}`
    : '';

  useEffect(() => {
    if (rol !== ROL_ESTUDIANTE) return undefined;

    const control = new AbortController();
    let activo = true;

    cargarProgreso({ signal: control.signal })
      .then((respuesta) => {
        if (!activo) return;
        setProgreso(respuesta);
        setErrorProgreso(null);
      })
      .catch((fallo) => {
        if (activo && fallo?.name !== 'AbortError') {
          setErrorProgreso(mensajeErrorProgresoGlobal(fallo));
        }
      });

    return () => {
      activo = false;
      control.abort();
    };
  }, [rol, cargarProgreso, refrescoProgreso, firmaLeccionActualizada]);

  // Punto de integración con Q-17: el dueño del intento entrega la lección que
  // GET /lecciones/:id devolvió al volver del cuestionario. No se recalcula nada.
  const contenidoMostrado = useMemo(
    () => aplicarLeccionActualizada(contenido, leccionActualizada),
    [contenido, leccionActualizada],
  );

  const recargar = () => {
    setCargando(true);
    setError(null);
    setIntentos((numero) => numero + 1);
  };

  const elegirLeccion = (leccion) => {
    if (typeof onSelectLeccion === 'function') {
      onSelectLeccion(leccion);
      return;
    }
    setLeccionSeleccionada(leccion);
  };

  const registrarProgreso = (actualizacion) => {
    setContenido((previo) => actualizarEstadoLeccionEnContenido(previo, actualizacion));
    setRefrescoProgreso((numero) => numero + 1);

    // Q-17 proporciona el estado oficial de la lección, pero no el estado agregado
    // de la unidad. Refresca el árbol para obtener también estadoUnidad del servidor;
    // no lo derives localmente a partir de las lecciones.
    if (
      actualizacion?.leccionId !== null &&
      actualizacion?.leccionId !== undefined &&
      ['PENDIENTE', 'ESTUDIADO'].includes(actualizacion?.estado)
    ) {
      setCargando(true);
      setError(null);
      setRefrescoContenido((numero) => numero + 1);
    }
  };

  if (leccionSeleccionada) {
    return (
      <LeccionDetalleScreen
        key={String(leccionSeleccionada.id)}
        leccion={leccionSeleccionada}
        rol={rol}
        perfilSesion={perfilSesion}
        onVolver={() => setLeccionSeleccionada(null)}
        onLeccionActualizada={registrarProgreso}
      />
    );
  }

  const unidades = contenidoMostrado?.unidades ?? [];
  const sinUnidades = !cargando && !error && unidades.length === 0;

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <EducationHero
          eyebrow="Aprendizaje"
          title="Unidades y lecciones"
          description="Contenido real de Química consultado desde la API."
          illustration={<ChemistryIcon type="book" inHero />}
        />
        {rol === ROL_ESTUDIANTE ? (
          <View style={styles.resumen}>
            <ResumenProgresoGlobal progreso={progreso} />
            {errorProgreso ? (
              <View>
                <Text accessibilityRole="alert" style={styles.resumenError}>
                  {errorProgreso}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reintentar carga del progreso global"
                  onPress={() => {
                    setErrorProgreso(null);
                    setRefrescoProgreso((numero) => numero + 1);
                  }}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Reintentar progreso</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {cargando ? (
        <View style={styles.center} accessibilityState={{ busy: true }}>
          <ActivityIndicator size="large" color={brandColors.primary} />
          <Text style={styles.centerText}>Cargando unidades y lecciones…</Text>
        </View>
      ) : null}

      {!cargando && error ? (
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={styles.centerTitle}>
            No se pudieron cargar las unidades
          </Text>
          <Text style={styles.centerText}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reintentar carga de unidades"
            onPress={recargar}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}

      {sinUnidades ? (
        <View style={styles.center}>
          <Text style={styles.centerTitle}>Sin unidades registradas</Text>
          <Text style={styles.centerText}>
            La API respondió correctamente, pero Química todavía no tiene unidades cargadas.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reintentar carga de unidades"
            onPress={recargar}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}

      {!cargando && !error && !sinUnidades ? (
        <FlatList
          data={unidades}
          keyExtractor={(unidad) => String(unidad.id ?? unidad.orden)}
          renderItem={({ item }) => <UnidadCard unidad={item} onElegirLeccion={elegirLeccion} />}
          style={styles.listArea}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brandColors.background },
  header: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  resumen: { marginTop: spacing.md, gap: spacing.sm },
  resumenError: { color: brandColors.errorText, fontSize: 14, lineHeight: 20 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  centerTitle: {
    color: brandColors.primary,
    fontSize: typography.title,
    fontWeight: '700',
    textAlign: 'center',
  },
  centerText: {
    color: brandColors.muted,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: 'center',
  },
  button: {
    marginTop: spacing.sm,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.primary,
  },
  buttonText: { color: brandColors.surface, fontSize: typography.body, fontWeight: '700' },
  listArea: { flex: 1 },
  list: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding: spacing.md,
    paddingBottom: spacing.lg,
  },
  separator: { height: spacing.md },
  card: {
    padding: spacing.md,
    borderRadius: brandRadius.card,
    backgroundColor: brandColors.surface,
    gap: spacing.sm,
    ...brandShadow,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { flex: 1, gap: 2 },
  unidadTitulo: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  meta: { color: brandColors.muted, fontSize: 14 },
  descripcion: { color: brandColors.muted, fontSize: typography.body, lineHeight: 22 },
  leccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: brandColors.border,
  },
  leccionPressed: { backgroundColor: brandColors.accentSurface },
  leccionOrden: {
    color: brandColors.secondary,
    fontSize: 14,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
  leccionInfo: { flex: 1, gap: 4 },
  leccionTitulo: { color: brandColors.text, fontSize: typography.body },
  flecha: { color: brandColors.muted, fontSize: 22 },
});
