const assert = require('node:assert/strict');
const { test, mock } = require('node:test');
const harness = require('./panelDocenteHarness.cjs');
const { nodos } = harness;
const ciclo = () => new Promise((resolve) => setImmediate(resolve));
const datos = (
  id = 4,
  estudiantes = [{ estudianteId: 9, nombreCompleto: 'Estudiante de prueba', username: 'prueba' }],
) => ({ curso: { id, nombre: `Curso ${id}` }, estudiantes });

function montar(obtenerEstudiantes) {
  const h = harness({ '../services/estudiantesCursoService': { obtenerEstudiantes } });
  const Componente = h.cargar('../screens/EstudiantesCursoScreen.jsx');
  const navigate = mock.fn();
  const abrir = (cursoId = 4, rol = 'DOCENTE') =>
    h.render(Componente, { rol, route: { params: { cursoId } }, navigation: { navigate } });
  const contexto = abrir();
  return { ...h, abrir, navigate, pantalla: () => h.render(contexto.type, contexto.props) };
}

test('Q-21: carga única, datos reales, selección hacia contrato Q-22 y contexto', async () => {
  const obtener = mock.fn(async () => datos());
  const h = montar(obtener);
  assert.ok(nodos(h.pantalla()).some((n) => n.type === 'ActivityIndicator'));
  h.efectos();
  await ciclo();
  const estudiante = nodos(h.pantalla()).find((n) => n.props.title === 'Estudiante de prueba');
  assert.equal(estudiante.props.description, 'prueba · Consultar rendimiento');
  estudiante.props.onPress();
  const [ruta, params] = h.navigate.mock.calls[0].arguments;
  assert.equal(ruta, 'RendimientoEstudiante');
  assert.equal(params.cursoId, 4);
  assert.equal(params.estudianteId, 9);
  assert.equal(obtener.mock.calls[0].arguments[0], 4);
  h.pantalla();
  h.efectos();
  await ciclo();
  assert.equal(obtener.mock.callCount(), 1);
  h.desmontar();
});

test('Q-21: curso sin estudiantes', async () => {
  const h = montar(async () => datos(4, []));
  h.pantalla();
  h.efectos();
  await ciclo();
  assert.ok(nodos(h.pantalla()).some((n) => n.props.title === 'Curso sin estudiantes'));
  assert.equal(h.navigate.mock.callCount(), 0);
  h.desmontar();
});

test('Q-21: roles e identificadores inválidos sin consultar ni navegar', async () => {
  const obtener = mock.fn();
  const h = montar(obtener);
  for (const id of [null, 0, -1, 'abc', '04', '9007199254740992']) {
    assert.ok(nodos(h.abrir(id)).some((n) => n.props.title === 'Curso no válido'));
  }
  for (const rol of ['ESTUDIANTE', null, 'OTRO']) {
    assert.ok(nodos(h.abrir(4, rol)).some((n) => n.props.title === 'Acceso no autorizado'));
  }
  h.efectos();
  await ciclo();
  assert.equal(obtener.mock.callCount(), 0);
  assert.equal(h.navigate.mock.callCount(), 0);
});

test('Q-21: ruta o parámetro ausente no inicia consulta', async () => {
  const obtener = mock.fn();
  const h = harness({ '../services/estudiantesCursoService': { obtenerEstudiantes: obtener } });
  const Componente = h.cargar('../screens/EstudiantesCursoScreen.jsx');
  for (const route of [undefined, {}, { params: {} }]) {
    const arbol = h.render(Componente, { rol: 'DOCENTE', route });
    assert.ok(nodos(arbol).some((n) => n.props.title === 'Curso no válido'));
    h.efectos();
  }
  await ciclo();
  assert.equal(obtener.mock.callCount(), 0);
});

for (const fallo of [400, 401, 403, 404, 500, 'ERR_NETWORK', 'ECONNABORTED']) {
  test(`Q-21: estado visual ${fallo} y política de reintento`, async () => {
    let error = true;
    const h = montar(async () => {
      if (error)
        throw typeof fallo === 'number' ? { response: { status: fallo } } : { code: fallo };
      return datos();
    });
    h.pantalla();
    h.efectos();
    await ciclo();
    const elementos = nodos(h.pantalla());
    assert.ok(elementos.some((n) => n.props.title === 'No se pudo completar la consulta'));
    const reintentar = elementos.find((n) => n.props.title === 'Reintentar');
    assert.equal(Boolean(reintentar), ![400, 401, 403, 404].includes(fallo));
    if (reintentar) {
      error = false;
      reintentar.props.onPress();
      assert.ok(nodos(h.pantalla()).some((n) => n.type === 'ActivityIndicator'));
      h.efectos();
      await ciclo();
      assert.ok(nodos(h.pantalla()).some((n) => n.props.title === 'Estudiante de prueba'));
    }
    h.desmontar();
  });
}

test('Q-21: cambio rápido de curso, key diferente, cancelación y respuesta tardía descartada', async () => {
  let resolver;
  const obtener = mock.fn(
    () =>
      new Promise((r) => {
        resolver = r;
      }),
  );
  const anterior = montar(obtener);
  assert.notEqual(anterior.abrir(4).key, anterior.abrir(5).key);
  anterior.pantalla();
  anterior.efectos();
  await ciclo();
  anterior.desmontar();
  assert.equal(obtener.mock.calls[0].arguments[1].signal.aborted, true);
  const cambios = anterior.cambios();
  resolver(datos());
  await ciclo();
  assert.equal(anterior.cambios(), cambios);
  const siguiente = montar(async () => datos(5, []));
  // El nuevo contexto comienza sin filas anteriores; React desmonta al cambiar key.
  const contexto = siguiente.abrir(5);
  assert.ok(
    nodos(siguiente.render(contexto.type, contexto.props)).some(
      (n) => n.type === 'ActivityIndicator',
    ),
  );
  siguiente.efectos();
  await ciclo();
  assert.ok(
    !nodos(siguiente.render(contexto.type, contexto.props)).some(
      (n) => n.props.title === 'Estudiante de prueba',
    ),
  );
  siguiente.desmontar();
});
