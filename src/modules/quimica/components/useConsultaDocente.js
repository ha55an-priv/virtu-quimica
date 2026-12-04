import { useIsFocused } from '@react-navigation/native';
import { useEffect, useState } from 'react';

// Una consulta por entrada o reintento. Cancelar al salir evita respuestas tardías.
export default function useConsultaDocente(consultar, habilitada) {
  const enfocada = useIsFocused();
  const [intento, setIntento] = useState(0);
  const [estado, setEstado] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    if (!habilitada || !enfocada) return;
    const controller = new AbortController();
    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) {
          setEstado({ loading: true, data: null, error: null });
          return consultar({ signal: controller.signal });
        }
      })
      .then((data) => {
        if (!controller.signal.aborted) setEstado({ loading: false, data, error: null });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setEstado({ loading: false, data: null, error });
      });
    return () => controller.abort();
  }, [consultar, habilitada, enfocada, intento]);

  return {
    ...estado,
    reintentar: () => {
      setEstado({ loading: true, data: null, error: null });
      setIntento((valor) => valor + 1);
    },
  };
}
