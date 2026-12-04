import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brandColors, brandRadius, brandShadow } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import EstadoProgresoLeccion from '../components/EstadoProgresoLeccion';
import { mensajeErrorContenido } from '../services/contenidoMappers.js';
import { obtenerLeccion } from '../services/contenidosService.js';
import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados.js';
import {
  crearControlInicio,
  iniciarCuestionario,
  INICIO_NO_ENVIADO,
  obtenerControlInicio,
} from '../services/cuestionariosService.js';
import { esIdAcademico } from '../services/identificadorAcademico.js';
import {
  ROL_ESTUDIANTE,
  errorContratoProgreso,
  estadoDeLeccion,
  explicacionProgresoLeccion,
  mensajeErrorProgreso,
  puedeMarcarLeccion,
} from '../services/progresoLeccion.js';
import { marcarLeccionEstudiada } from '../services/progresoLeccionService.js';
import CuestionarioSecuencialScreen from './CuestionarioSecuencialScreen.jsx';

function Seccion({ titulo, contenido }) {
  if (!contenido) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{titulo}</Text>
      <Text style={styles.sectionBody}>{contenido}</Text>
    </View>
  );
}

function esRechazoDeInicio(fallo) {
  const status = fallo?.response?.status;
  // Solo los rechazos explícitos permiten habilitar otro inicio.
  return [400, 401, 403, 404].includes(status);
}

/**
 * Detalle de una lección con el progreso oficial de GET /lecciones/:id.
 * Solo habilita el marcado manual de lecciones sin cuestionario y de una cuenta ESTUDIANTE.
 * El backend sigue siendo la autoridad: la pantalla nunca calcula aprobación ni porcentajes.
 */
export default function LeccionDetalleScreen({
  leccion,
  rol,
  perfilSesion,
  cargarLeccion = obtenerLeccion,
  marcarEstudiada = marcarLeccionEstudiada,
  iniciarIntento = iniciarCuestionario,
  onVolver,
  onLeccionActualizada,
}) {
  const [detalle, setDetalle] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [intentos, setIntentos] = useState(0);
  const [marcando, setMarcando] = useState(false);
  const [errorMarcado, setErrorMarcado] = useState(null);
  const [avisoMarcado, setAvisoMarcado] = useState(null);
  const marcadoEnCurso = useRef(false);
  const [controlInicio] = useState(() =>
    perfilSesion ? obtenerControlInicio(perfilSesion, leccion?.id) : crearControlInicio(),
  );
  const cuestionario = useSyncExternalStore(
    controlInicio.suscribir,
    controlInicio.obtenerEstado,
    controlInicio.obtenerEstado,
  );

  const idLeccion = leccion?.id;
  const idInvalido = idLeccion === null || idLeccion === undefined;
  const errorMostrado = idInvalido ? 'No se seleccionó ninguna lección.' : error;
  const cargandoMostrado = !idInvalido && cargando;

  useEffect(() => {
    if (idInvalido) return undefined;

    const control = new AbortController();
    let activo = true;

    cargarLeccion(idLeccion, { signal: control.signal })
      .then((respuesta) => {
        if (activo) setDetalle(respuesta);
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
  }, [idInvalido, idLeccion, cargarLeccion, intentos]);

  const recargar = () => {
    setCargando(true);
    setError(null);
    setErrorMarcado(null);
    setAvisoMarcado(null);
    setIntentos((numero) => numero + 1);
  };

  const puedeMarcar = !cargandoMostrado && puedeMarcarLeccion(detalle, rol);
  const estadoActual = detalle ? estadoDeLeccion(detalle) : null;
  const puedeIniciar =
    rol === ROL_ESTUDIANTE &&
    detalle?.tieneCuestionario === true &&
    esIdAcademico(detalle.cuestionarioId);
  const explicacion =
    detalle && (estadoActual !== null || rol === ROL_ESTUDIANTE)
      ? explicacionProgresoLeccion(detalle, rol)
      : null;

  const marcarEstudiadaAhora = async () => {
    if (marcadoEnCurso.current || !puedeMarcar) return;
    marcadoEnCurso.current = true;
    setMarcando(true);
    setErrorMarcado(null);
    setAvisoMarcado(null);
    try {
      const actualizacion = await marcarEstudiada(idLeccion);
      if (
        String(actualizacion?.leccionId) !== String(idLeccion) ||
        actualizacion?.estado !== 'ESTUDIADO'
      ) {
        throw errorContratoProgreso();
      }
      setDetalle((previo) =>
        previo ? { ...previo, estadoEstudiante: actualizacion.estado } : previo,
      );
      setAvisoMarcado('El servidor registró esta lección como estudiada.');
      if (typeof onLeccionActualizada === 'function') onLeccionActualizada(actualizacion);
    } catch (fallo) {
      setErrorMarcado(mensajeErrorProgreso(fallo));
    } finally {
      marcadoEnCurso.current = false;
      setMarcando(false);
    }
  };

  const sinContenido =
    !cargandoMostrado && !errorMostrado && detalle && !detalle.definicion && !detalle.ejemplo;

  const iniciar = async () => {
    if (!puedeIniciar || !['listo', 'error'].includes(controlInicio.obtenerEstado().fase)) return;
    controlInicio.actualizar({ fase: 'iniciando' });
    try {
      let referenciaLocalMs;
      const intento = await iniciarIntento(detalle.cuestionarioId, {
        leccionId: idLeccion,
        antesDeEnviar: () => {
          referenciaLocalMs = Date.now();
        },
      });
      const flujo = crearCuestionarioConResultados({
        intento,
        referenciaLocalMs,
        cuestionarioId: detalle.cuestionarioId,
      });
      controlInicio.actualizar({ fase: 'activo', flujo });
    } catch (fallo) {
      const mensaje =
        fallo?.code === 'Q16_CONTRATO_INVALIDO' ? fallo.message : mensajeErrorContenido(fallo);
      if (fallo?.code === INICIO_NO_ENVIADO) {
        controlInicio.actualizar({
          fase: 'error',
          error: `No se envió la solicitud de inicio. ${mensajeErrorContenido(fallo.cause)} Puedes reintentar.`,
        });
        return;
      }
      if (esRechazoDeInicio(fallo)) {
        controlInicio.actualizar({ fase: 'error', error: mensaje });
        return;
      }
      controlInicio.actualizar({
        fase: 'incierto',
        error: `${mensaje} No es posible comprobar si el servidor registró el intento; volver a abrir esta lección no habilita otro inicio durante esta sesión.`,
      });
    }
  };

  const volverDelCuestionario = async (leccionActualizada) => {
    const estado = leccionActualizada.estadoEstudiante;
    await onLeccionActualizada?.({ leccionId: leccionActualizada.id, estado });
    setDetalle((previo) => ({ ...previo, estadoEstudiante: estado }));
    controlInicio.actualizar({ fase: 'listo' });
  };

  const salirDelCuestionario = () => {
    controlInicio.actualizar({ fase: 'listo' });
    recargar();
  };

  if (cuestionario.fase === 'activo' && !cargandoMostrado && !errorMostrado) {
    return (
      <CuestionarioSecuencialScreen
        flujo={cuestionario.flujo}
        onVolver={volverDelCuestionario}
        onSalir={salirDelCuestionario}
      />
    );
  }

  const botonInicioHabilitado = cuestionario.fase === 'listo' || cuestionario.fase === 'error';

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Volver a unidades y lecciones"
        onPress={onVolver}
        style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
      >
        <Text style={styles.backText}>← Volver</Text>
      </Pressable>

      {cargandoMostrado ? (
        <View style={styles.center} accessibilityState={{ busy: true }}>
          <ActivityIndicator size="large" color={brandColors.primary} />
          <Text style={styles.centerText}>Cargando la lección…</Text>
        </View>
      ) : null}

      {!cargandoMostrado && errorMostrado ? (
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={styles.centerTitle}>
            No se pudo cargar la lección
          </Text>
          <Text style={styles.centerText}>{errorMostrado}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reintentar carga de la lección"
            onPress={recargar}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}

      {!cargandoMostrado && !errorMostrado && detalle ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>{detalle.unidad?.titulo ?? 'Lección'}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {detalle.titulo}
          </Text>

          {estadoActual !== null ? (
            <View style={styles.progreso}>
              <EstadoProgresoLeccion leccion={detalle} />
              {explicacion ? <Text style={styles.progresoTexto}>{explicacion}</Text> : null}
            </View>
          ) : explicacion ? (
            <Text style={styles.progresoTexto}>{explicacion}</Text>
          ) : null}

          {puedeMarcar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Marcar lección como estudiada"
              accessibilityState={{ disabled: marcando, busy: marcando }}
              disabled={marcando}
              onPress={() => void marcarEstudiadaAhora()}
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                marcando && styles.buttonDisabled,
              ]}
            >
              <Text style={styles.buttonText}>
                {marcando ? 'Registrando en el servidor…' : 'Marcar como estudiada'}
              </Text>
            </Pressable>
          ) : null}

          {puedeIniciar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Iniciar cuestionario"
              accessibilityState={{
                disabled: !botonInicioHabilitado,
                busy: cuestionario.fase === 'iniciando',
              }}
              disabled={!botonInicioHabilitado}
              onPress={() => void iniciar()}
              style={[styles.button, !botonInicioHabilitado && styles.buttonDisabled]}
            >
              <Text style={styles.buttonText}>
                {cuestionario.fase === 'iniciando'
                  ? 'Iniciando cuestionario…'
                  : 'Iniciar cuestionario'}
              </Text>
            </Pressable>
          ) : null}
          {['error', 'incierto'].includes(cuestionario.fase) ? (
            <Text accessibilityRole="alert" style={styles.error}>
              No se pudo confirmar el inicio. {cuestionario.error}
            </Text>
          ) : null}

          {errorMarcado ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {errorMarcado}
            </Text>
          ) : null}
          {avisoMarcado ? (
            <Text accessibilityRole="status" style={styles.aviso}>
              {avisoMarcado}
            </Text>
          ) : null}

          <Seccion titulo="Definición" contenido={detalle.definicion} />
          <Seccion titulo="Ejemplo" contenido={detalle.ejemplo} />
          {sinContenido ? (
            <View style={styles.empty}>
              <Text style={styles.centerText}>
                El backend no registró texto teórico para esta lección.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brandColors.background },
  back: { alignSelf: 'flex-start', margin: spacing.md, padding: spacing.sm },
  backPressed: { opacity: 0.7 },
  backText: { color: brandColors.primary, fontSize: typography.body, fontWeight: '700' },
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.primary,
  },
  buttonPressed: { backgroundColor: brandColors.pressed },
  buttonDisabled: { backgroundColor: brandColors.disabled },
  buttonText: { color: brandColors.surface, fontSize: typography.body, fontWeight: '700' },
  progreso: { gap: spacing.sm },
  progresoTexto: { color: brandColors.muted, fontSize: typography.body, lineHeight: 22 },
  error: { color: brandColors.errorText, fontSize: typography.body, lineHeight: 22 },
  aviso: { color: brandColors.secondary, fontSize: typography.body, fontWeight: '700' },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding: spacing.md,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  eyebrow: { color: brandColors.secondary, fontSize: 14, fontWeight: '700' },
  title: { color: brandColors.primary, fontSize: typography.title, fontWeight: '800' },
  section: {
    padding: spacing.md,
    borderRadius: brandRadius.card,
    backgroundColor: brandColors.surface,
    gap: spacing.sm,
    ...brandShadow,
  },
  sectionTitle: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  sectionBody: { color: brandColors.text, fontSize: typography.body, lineHeight: 24 },
  empty: {
    padding: spacing.md,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.accentSurface,
  },
});
