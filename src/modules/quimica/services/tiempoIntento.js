// Referencia LOCAL conservadora: Swagger no entrega inicio ni vencimiento oficiales.
export function crearReferenciaTiempo(datos, referenciaLocalMs, ahora = Date.now) {
  const limite = datos?.tiempoLimiteSegundos;
  const valido =
    typeof limite === 'number' &&
    Number.isFinite(limite) &&
    limite > 0 &&
    Number.isSafeInteger(Math.ceil(limite * 1000));
  const tiempoLimiteSegundos = valido ? limite : 300;
  const lectura = ahora();
  const inicioLocalMs = Number.isFinite(referenciaLocalMs)
    ? Math.min(referenciaLocalMs, lectura)
    : lectura;
  return Object.freeze({
    inicioLocalMs,
    vencimientoLocalMs: inicioLocalMs + tiempoLimiteSegundos * 1000,
    tiempoLimiteSegundos,
    origen: valido ? 'backend' : 'requisito-300s',
  });
}

/** El reloj se consulta de nuevo al regresar; nunca se cuentan ticks como segundos. */
export function vigilarTiempoIntento(
  flujo,
  appState,
  { programar = setInterval, cancelar = clearInterval } = {},
) {
  flujo.verificarTiempo();
  const temporizador = programar(() => flujo.verificarTiempo(), 1000);
  const suscripcion = appState.addEventListener('change', (estado) => {
    if (estado === 'active') flujo.verificarTiempo();
  });
  return () => {
    cancelar(temporizador);
    suscripcion.remove();
  };
}
