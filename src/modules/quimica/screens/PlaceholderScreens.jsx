import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { brandColors } from '../../../config/brandTheme';
import { spacing } from '../../../config/theme';
import {
  EducationAction,
  EducationHero,
  EducationMessage,
  EducationScreen,
} from '../../../shared/components/EducationLayout';
import BuscadorElementos from '../components/BuscadorElementos';
import ElementoCard from '../components/ElementoCard';
import ChemistryIcon from '../components/ChemistryIcon';
import EstadoCatalogoPorDefecto from '../components/EstadoCatalogo';
import { QUIMICA_ROUTES } from '../routes';
import { notificarSeleccion, resolverElementos } from '../services/catalogoIntegration';
import { filtrarElementos as filtrarElementosPorDefecto } from '../services/filtrarElementos';

function InicioScreen({ navigation, nombreCompleto, docente = false }) {
  const nombre = typeof nombreCompleto === 'string' ? nombreCompleto.trim() : '';
  const saludo = nombre ? `Hola, ${nombre}` : 'Te damos la bienvenida';
  const role = docente ? 'Docente' : 'Estudiante';

  return (
    <EducationScreen>
      <EducationHero
        eyebrow={`Virtu Química · ${role}`}
        title={saludo}
        description={
          docente
            ? 'Consulta los recursos de Química para preparar tus clases.'
            : 'Explora los temas de Química y conoce los elementos de la tabla periódica.'
        }
        illustration={<ChemistryIcon type="atom" inHero />}
      />
      {docente && (
        <EducationAction
          title="Mis cursos"
          description="Cursos asignados y supervisión de estudiantes."
          icon={<ChemistryIcon type="book" />}
          onPress={() => navigation.navigate(QUIMICA_ROUTES.cursosDocente)}
        />
      )}
      <EducationAction
        title="Lecciones"
        description="Unidades y temas de Química."
        icon={<ChemistryIcon type="book" />}
        onPress={() => navigation.navigate(QUIMICA_ROUTES.unidadesLecciones)}
      />
      <EducationAction
        title="Catálogo de elementos"
        description="Elementos y fichas de la tabla periódica."
        icon={<ChemistryIcon type="table" />}
        onPress={() => navigation.navigate(QUIMICA_ROUTES.catalogo)}
      />
    </EducationScreen>
  );
}

export function InicioEstudianteScreen({ navigation, nombreCompleto }) {
  return <InicioScreen navigation={navigation} nombreCompleto={nombreCompleto} />;
}

export function InicioDocenteScreen({ navigation, nombreCompleto }) {
  return <InicioScreen navigation={navigation} nombreCompleto={nombreCompleto} docente />;
}

function MensajeSinCoincidencias() {
  return (
    <EducationMessage
      title="No se encontraron elementos"
      description="Ajusta o limpia la búsqueda para ver el catálogo completo."
      icon={<ChemistryIcon type="table" />}
    />
  );
}

/**
 * Listado del catálogo (RF-Q-02).
 *
 * Contrato de props para integración:
 * - `elementos`: array de objetos `{ id, nombre, simbolo, numeroAtomico, clasificacion?, descripcion? }`.
 * - `consulta` + `filtrarElementos(elementos, consulta)`: por defecto usa el buscador real
 *   de Rodrigo; se pueden sobrescribir para integrar otro proveedor.
 * - `buscador`: nodo React o función `({ consulta, onConsultaChange }) => nodo`; por defecto
 *   se renderiza `BuscadorElementos`, así que es usable desde el inicio de la app.
 * - `EstadoCatalogo`: por defecto usa el componente de RF-Q-03.
 * - `loading`, `error`, `onRetry`: estados de la fuente de datos.
 * - `onSelectElement(elemento)`: callback prioritario; si no existe, usa `navigation`.
 */
export function CatalogoScreen({
  navigation,
  elementos,
  consulta: consultaExterna,
  filtrarElementos = filtrarElementosPorDefecto,
  buscador,
  onConsultaChange,
  EstadoCatalogo: EstadoCatalogoPersonalizado,
  loading = false,
  error = null,
  onRetry,
  onSelectElement,
}) {
  const [consultaInterna, setConsultaInterna] = useState('');
  const consulta = consultaExterna ?? consultaInterna;
  const EstadoCatalogo = EstadoCatalogoPersonalizado || EstadoCatalogoPorDefecto;

  const actualizarConsulta = (texto) => {
    if (typeof onConsultaChange === 'function') {
      onConsultaChange(texto);
      return;
    }
    setConsultaInterna(texto);
  };

  const elementosFiltrados = useMemo(
    () => resolverElementos(elementos, consulta, filtrarElementos),
    [elementos, consulta, filtrarElementos],
  );

  const seleccionar = (elemento) => {
    notificarSeleccion(elemento, onSelectElement, navigation, QUIMICA_ROUTES.fichaElemento);
  };

  const buscadorNode =
    typeof buscador === 'function'
      ? buscador({ consulta, onConsultaChange: actualizarConsulta })
      : (buscador ?? <BuscadorElementos value={consulta} onChangeText={actualizarConsulta} />);

  const lista = (
    <FlatList
      data={elementosFiltrados}
      keyExtractor={(item, index) => String(item?.id ?? `elemento-${index}`)}
      renderItem={({ item }) => <ElementoCard elemento={item} onPress={() => seleccionar(item)} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      style={styles.listArea}
      contentContainerStyle={styles.list}
      ListEmptyComponent={<MensajeSinCoincidencias />}
    />
  );

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <EducationHero
          eyebrow="Tabla periódica"
          title="Catálogo de elementos"
          description="Selecciona un elemento para abrir su ficha."
          illustration={<ChemistryIcon type="table" inHero />}
        />
        {buscadorNode}
      </View>
      <EstadoCatalogo loading={loading} error={error} items={elementos} onRetry={onRetry}>
        {lista}
      </EstadoCatalogo>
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
    gap: spacing.sm,
  },
  listArea: { flex: 1 },
  list: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  separator: { height: spacing.sm },
});
