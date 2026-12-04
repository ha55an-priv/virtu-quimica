import { ActivityIndicator } from 'react-native';

import { brandColors } from '../../../config/brandTheme';
import { EducationAction, EducationMessage } from '../../../shared/components/EducationLayout';
import { errorPanelDocente } from '../services/errorPanelDocente';

export default function EstadoPanelDocente({ loading, error, reintentar, vacio, children }) {
  if (loading)
    return <ActivityIndicator accessibilityLabel="Cargando" color={brandColors.primary} />;
  if (error) {
    const fallo = errorPanelDocente(error);
    return (
      <>
        <EducationMessage title="No se pudo completar la consulta" description={fallo.mensaje} />
        {fallo.reintentar && <EducationAction title="Reintentar" onPress={reintentar} />}
      </>
    );
  }
  if (vacio) return <EducationMessage title={vacio.title} description={vacio.description} />;
  return children;
}
