import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { brandColors, brandRadius } from '../../../config/brandTheme';
import { spacing, typography } from '../../../config/theme';
import {
  EducationAction,
  EducationCard,
  EducationHero,
  EducationMessage,
  EducationScreen,
} from '../../../shared/components/EducationLayout';
import { ROLES } from '../../../shared/services/authService';
import ChemistryIcon from '../components/ChemistryIcon';
import { mensajeErrorContenido } from '../services/contenidoMappers';
import { esIdAcademico } from '../services/identificadorAcademico';
import { obtenerRendimiento } from '../services/rendimientoEstudianteService';
import UnidadesLeccionesScreen from './UnidadesLeccionesScreen';

function textoDisponible(valor) {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : null;
}

function fechaDisponible(valor) {
  const texto = textoDisponible(valor);
  return texto && !Number.isNaN(Date.parse(texto)) ? new Date(texto).toLocaleString() : null;
}

function DetallePregunta({ pregunta }) {
  return (
    <EducationCard>
      {textoDisponible(pregunta.enunciado) && (
        <Text accessibilityRole="header" style={styles.title}>
          {pregunta.enunciado}
        </Text>
      )}
      {typeof pregunta.acerto === 'boolean' && (
        <Text style={styles.body}>{pregunta.acerto ? 'Correcta' : 'Incorrecta'}</Text>
      )}
      {textoDisponible(pregunta.respuestaDadaTexto) && (
        <Text style={styles.body}>Respuesta del estudiante: {pregunta.respuestaDadaTexto}</Text>
      )}
      {textoDisponible(pregunta.respuestaCorrectaTexto) && (
        <Text style={styles.body}>Respuesta correcta: {pregunta.respuestaCorrectaTexto}</Text>
      )}
      {textoDisponible(pregunta.solucionExplicacion) && (
        <Text style={styles.body}>{pregunta.solucionExplicacion}</Text>
      )}
    </EducationCard>
  );
}

function Reporte({ datos }) {
  const estado = { ESTUDIADO: 'Estudiada', PENDIENTE: 'Pendiente' };
  const progreso = Object.hasOwn(estado, datos?.estadoLeccion) ? estado[datos.estadoLeccion] : null;
  const aprobado = typeof datos?.aprobado === 'boolean' ? datos.aprobado : null;
  const metricas = [
    ['Nota vigente', datos?.notaVigente],
    ['Aciertos', datos?.aciertosTotales],
    ['Desaciertos', datos?.desaciertosTotales],
    ['Intentos realizados', datos?.intentosRealizados],
  ].filter(([, valor]) => Number.isFinite(valor));
  const fechaEjecucion = fechaDisponible(datos?.fechaEjecucion);
  const fechaCompletado = fechaDisponible(datos?.fechaCompletado);
  const sinIntentos = datos?.tieneCuestionario === true && datos.intentosRealizados === 0;
  const preguntas = Array.isArray(datos?.detallePreguntas)
    ? datos.detallePreguntas.filter(
        (pregunta) =>
          typeof pregunta?.acerto === 'boolean' ||
          textoDisponible(pregunta?.enunciado) ||
          textoDisponible(pregunta?.respuestaDadaTexto) ||
          textoDisponible(pregunta?.respuestaCorrectaTexto) ||
          textoDisponible(pregunta?.solucionExplicacion),
      )
    : [];
  const tieneResumen =
    progreso || aprobado !== null || metricas.length > 0 || fechaEjecucion || fechaCompletado;

  if (!tieneResumen && !preguntas.length) {
    return (
      <EducationMessage
        title="Sin información de rendimiento"
        description="No hay datos académicos disponibles para esta lección."
      />
    );
  }

  return (
    <>
      {tieneResumen && (
        <EducationCard>
          <Text accessibilityRole="header" style={styles.title}>
            Resumen académico
          </Text>
          {progreso && <Text style={styles.body}>Progreso de la lección: {progreso}</Text>}
          {aprobado !== null && (
            <Text style={[styles.approval, !aprobado && styles.failed]}>
              {aprobado ? 'Aprobado' : 'Reprobado'}
            </Text>
          )}
          {metricas.length > 0 && (
            <View style={styles.metrics}>
              {metricas.map(([etiqueta, valor]) => (
                <View key={etiqueta} style={styles.metric}>
                  <Text style={styles.body}>{etiqueta}</Text>
                  <Text style={styles.value}>{valor}</Text>
                </View>
              ))}
            </View>
          )}
          {fechaEjecucion && <Text style={styles.body}>Fecha de ejecución: {fechaEjecucion}</Text>}
          {fechaCompletado && (
            <Text style={styles.body}>Fecha de finalización: {fechaCompletado}</Text>
          )}
        </EducationCard>
      )}
      {sinIntentos && (
        <EducationMessage
          title="Cuestionario sin intentos"
          description={
            textoDisponible(datos.mensaje) ?? 'El estudiante aún no ha rendido este cuestionario.'
          }
        />
      )}
      {preguntas.length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.title}>
            Detalle de preguntas
          </Text>
          {preguntas.map((pregunta, indice) => (
            <DetallePregunta key={`${pregunta.preguntaId ?? ''}-${indice}`} pregunta={pregunta} />
          ))}
        </>
      )}
    </>
  );
}

function ConsultaRendimiento({ estudianteId, leccion, onElegirOtra }) {
  const [estado, setEstado] = useState({ fase: 'carga' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    obtenerRendimiento(estudianteId, leccion.id, { signal: control.signal })
      .then((datos) => {
        if (!control.signal.aborted) setEstado({ fase: 'reporte', datos });
      })
      .catch((error) => {
        if (!control.signal.aborted) setEstado({ fase: 'error', error });
      });
    return () => control.abort();
  }, [estudianteId, leccion.id, intento]);

  const status = estado.error?.response?.status;
  const sinPermiso = status === 401 || status === 403;
  const reintentar = () => {
    setEstado({ fase: 'carga' });
    setIntento((actual) => actual + 1);
  };

  return (
    <EducationScreen>
      <EducationHero
        eyebrow="Rendimiento académico · Química"
        title={leccion.titulo}
        description={
          textoDisponible(estado.datos?.estudiante?.nombreCompleto) ?? 'Consulta de solo lectura'
        }
        illustration={<ChemistryIcon type="book" inHero />}
      />
      {estado.fase === 'carga' && (
        <EducationCard>
          <View accessibilityState={{ busy: true }} style={styles.loading}>
            <ActivityIndicator color={brandColors.primary} />
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Cargando rendimiento…
            </Text>
          </View>
        </EducationCard>
      )}
      {estado.fase === 'error' && (
        <>
          <EducationMessage
            title={sinPermiso ? 'Acceso no autorizado' : 'No se pudo consultar el rendimiento'}
            description={
              status === 403
                ? 'Tu cuenta no tiene permiso para consultar este reporte.'
                : mensajeErrorContenido(estado.error)
            }
          />
          {!sinPermiso && <EducationAction title="Reintentar" onPress={reintentar} />}
        </>
      )}
      {estado.fase === 'reporte' && <Reporte datos={estado.datos} />}
      <EducationAction title="Elegir otra lección" onPress={onElegirOtra} />
    </EducationScreen>
  );
}

function SeleccionRendimiento({ estudianteId }) {
  const [leccion, setLeccion] = useState(null);

  if (leccion && !esIdAcademico(leccion.id)) {
    return (
      <EducationScreen>
        <EducationMessage
          title="Lección no disponible"
          description="El contenido no incluye un identificador válido para esta lección."
        />
        <EducationAction title="Elegir otra lección" onPress={() => setLeccion(null)} />
      </EducationScreen>
    );
  }
  if (leccion) {
    return (
      <ConsultaRendimiento
        estudianteId={estudianteId}
        leccion={leccion}
        onElegirOtra={() => setLeccion(null)}
      />
    );
  }
  return <UnidadesLeccionesScreen onSelectLeccion={setLeccion} />;
}

export default function RendimientoEstudianteScreen({ route, rol }) {
  const { cursoId, estudianteId } = route?.params ?? {};
  const autorizado = rol === ROLES.docente;
  if (!autorizado || !esIdAcademico(cursoId) || !esIdAcademico(estudianteId)) {
    return (
      <EducationScreen>
        <EducationMessage
          title={autorizado ? 'Faltan datos de la consulta' : 'Acceso no autorizado'}
          description={
            autorizado
              ? 'Vuelve a la pantalla anterior y selecciona un curso y un estudiante válidos.'
              : 'El rendimiento académico está reservado para docentes.'
          }
        />
      </EducationScreen>
    );
  }
  return <SeleccionRendimiento key={`${cursoId}:${estudianteId}`} estudianteId={estudianteId} />;
}

const styles = StyleSheet.create({
  title: { color: brandColors.primary, fontSize: 18, fontWeight: '700' },
  body: { color: brandColors.text, fontSize: typography.body },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: {
    flexGrow: 1,
    padding: spacing.sm,
    borderRadius: brandRadius.control,
    backgroundColor: brandColors.background,
  },
  value: { color: brandColors.primary, fontSize: typography.title, fontWeight: '800' },
  approval: {
    alignSelf: 'flex-start',
    backgroundColor: brandColors.accentSurface,
    color: brandColors.primary,
    borderRadius: brandRadius.control,
    padding: spacing.sm,
    fontWeight: '700',
  },
  failed: { color: brandColors.errorText, backgroundColor: brandColors.errorSurface },
});
