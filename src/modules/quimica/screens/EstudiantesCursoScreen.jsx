import { useCallback } from 'react';

import {
  EducationAction,
  EducationHero,
  EducationMessage,
  EducationScreen,
} from '../../../shared/components/EducationLayout';
import { ROLES } from '../../../shared/services/authService';
import EstadoPanelDocente from '../components/EstadoPanelDocente';
import useConsultaDocente from '../components/useConsultaDocente';
import { QUIMICA_ROUTES } from '../routes';
import { obtenerEstudiantes } from '../services/estudiantesCursoService';
import { esIdAcademico } from '../services/identificadorAcademico';

function EstudiantesDelCurso({ cursoId, navigation }) {
  const consultar = useCallback((opciones) => obtenerEstudiantes(cursoId, opciones), [cursoId]);
  const consulta = useConsultaDocente(consultar, true);
  const curso = consulta.data?.curso;
  return (
    <EducationScreen>
      <EducationHero
        eyebrow="Panel docente · Estudiantes"
        title={typeof curso?.nombre === 'string' ? curso.nombre : `Curso ${cursoId}`}
        description="Selecciona un estudiante para consultar su rendimiento por lección."
      />
      <EstadoPanelDocente
        {...consulta}
        vacio={
          consulta.data?.estudiantes.length === 0 && {
            title: 'Curso sin estudiantes',
            description: 'Todavía no hay estudiantes inscritos en este curso.',
          }
        }
      >
        {consulta.data?.estudiantes.map((estudiante) => (
          <EducationAction
            key={String(estudiante.estudianteId)}
            title={
              typeof estudiante.nombreCompleto === 'string' && estudiante.nombreCompleto.trim()
                ? estudiante.nombreCompleto
                : `Estudiante ${estudiante.estudianteId}`
            }
            description={
              typeof estudiante.username === 'string'
                ? `${estudiante.username} · Consultar rendimiento`
                : 'Consultar rendimiento'
            }
            onPress={() => {
              if (esIdAcademico(cursoId) && esIdAcademico(estudiante.estudianteId)) {
                navigation.navigate(QUIMICA_ROUTES.rendimientoEstudiante, {
                  cursoId,
                  estudianteId: estudiante.estudianteId,
                });
              }
            }}
          />
        ))}
      </EstadoPanelDocente>
    </EducationScreen>
  );
}

export default function EstudiantesCursoScreen({ route, navigation, rol }) {
  if (rol !== ROLES.docente)
    return (
      <EducationScreen>
        <EducationMessage
          title="Acceso no autorizado"
          description="Se requiere una sesión docente."
        />
      </EducationScreen>
    );
  const cursoId = route?.params?.cursoId;
  if (!esIdAcademico(cursoId))
    return (
      <EducationScreen>
        <EducationMessage
          title="Curso no válido"
          description="Regresa a Mis cursos y selecciona un curso válido."
        />
      </EducationScreen>
    );
  // Cambiar el curso desmonta la consulta anterior y descarta sus datos inmediatamente.
  return <EstudiantesDelCurso key={String(cursoId)} cursoId={cursoId} navigation={navigation} />;
}
