import { useState } from 'react';

import {
  EducationAction,
  EducationHero,
  EducationMessage,
  EducationScreen,
} from '../../../shared/components/EducationLayout';
import { ROLES } from '../../../shared/services/authService';
import EstadoPanelDocente from '../components/EstadoPanelDocente';
import useConsultaDocente from '../components/useConsultaDocente';
import { obtenerCursos } from '../services/cursosDocenteService';

export default function CursosDocenteScreen({ rol }) {
  const consulta = useConsultaDocente(obtenerCursos, rol === ROLES.docente);
  const [seleccionado, setSeleccionado] = useState(null);
  if (rol !== ROLES.docente)
    return (
      <EducationScreen>
        <EducationMessage
          title="Acceso no autorizado"
          description="Se requiere una sesión docente."
        />
      </EducationScreen>
    );
  return (
    <EducationScreen>
      <EducationHero
        eyebrow="Panel docente"
        title="Mis cursos"
        description="Consulta tus cursos asignados y selecciona uno."
      />
      <EstadoPanelDocente
        {...consulta}
        vacio={
          consulta.data?.length === 0 && {
            title: 'Sin cursos asignados',
            description: 'Todavía no tienes cursos asignados para supervisar.',
          }
        }
      >
        {consulta.data?.map((curso) => (
          <EducationAction
            key={String(curso.id)}
            title={curso.nombre || `Curso ${curso.id}`}
            description={[
              curso.colegio?.nombre,
              Number.isInteger(curso.totalEstudiantes) && curso.totalEstudiantes >= 0
                ? `${curso.totalEstudiantes} estudiantes`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => setSeleccionado(curso.id)}
          />
        ))}
        {seleccionado !== null && (
          <EducationMessage
            title="Curso seleccionado"
            description={`Curso ${seleccionado}. El listado de estudiantes se integra en Q-21.`}
          />
        )}
      </EstadoPanelDocente>
    </EducationScreen>
  );
}
