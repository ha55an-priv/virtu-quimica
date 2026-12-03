const assert = require('node:assert/strict');
const { test, mock } = require('node:test');
const harness = require('./panelDocenteHarness.cjs');
const { nodos } = harness;
const ciclo = () => new Promise((resolve) => setImmediate(resolve));

for (const fallo of [
  { response: { status: 401 } },
  { response: { status: 403 } },
  { code: 'ECONNABORTED' },
]) {
  test(`Q-20: estado visual ${fallo.response?.status || fallo.code}`, async () => {
    const h = montar(async () => {
      throw fallo;
    });
    h.pantalla();
    h.efectos();
    await ciclo();
    const elementos = nodos(h.pantalla());
    assert.ok(elementos.some((n) => n.props.title === 'No se pudo completar la consulta'));
    assert.equal(
      elementos.some((n) => n.props.title === 'Reintentar'),
      !fallo.response,
    );
    h.desmontar();
  });
}

test('Q-20: desmontaje ignora respuesta pendiente', async () => {
  let resolver;
  const h = montar(
    () =>
      new Promise((r) => {
        resolver = r;
      }),
  );
  h.pantalla();
  h.efectos();
  await ciclo();
  h.desmontar();
  const cambios = h.cambios();
  resolver([]);
  await ciclo();
  assert.equal(h.cambios(), cambios);
});

function montar(obtenerCursos) {
  const h = harness({ '../services/cursosDocenteService': { obtenerCursos } });
  const Componente = h.cargar('../screens/CursosDocenteScreen.jsx');
  const navigate = mock.fn();
  return {
    ...h,
    navigate,
    pantalla: (rol = 'DOCENTE') => h.render(Componente, { rol, navigation: { navigate } }),
  };
}

test('Q-20: carga única, curso real, selección e identificador', async () => {
  const obtener = mock.fn(async () => [{ id: 17, nombre: 'Curso de prueba', totalEstudiantes: 0 }]);
  const h = montar(obtener);
  assert.ok(nodos(h.pantalla()).some((n) => n.type === 'ActivityIndicator'));
  h.efectos();
  await ciclo();
  const curso = nodos(h.pantalla()).find((n) => n.props.title === 'Curso de prueba');
  assert.equal(curso.props.description, '0 estudiantes');
  curso.props.onPress();
  assert.equal(h.navigate.mock.calls[0].arguments[0], 'EstudiantesCurso');
  assert.equal(h.navigate.mock.calls[0].arguments[1].cursoId, 17);
  h.efectos();
  await ciclo();
  assert.equal(obtener.mock.callCount(), 1);
  h.desmontar();
});

test('Q-20: sin cursos y acceso denegado sin solicitudes', async () => {
  const obtener = mock.fn(async () => []);
  const h = montar(obtener);
  h.pantalla();
  h.efectos();
  await ciclo();
  assert.ok(nodos(h.pantalla()).some((n) => n.props.title === 'Sin cursos asignados'));
  h.desmontar();
  for (const rol of ['ESTUDIANTE', undefined, 'OTRO']) {
    const otro = montar(obtener);
    otro.pantalla(rol === undefined ? null : rol);
    otro.efectos();
    await ciclo();
    assert.ok(
      nodos(otro.pantalla(rol === undefined ? null : rol)).some(
        (n) => n.props.title === 'Acceso no autorizado',
      ),
    );
  }
  assert.equal(obtener.mock.callCount(), 1);
});

test('Q-20: error de red, reintento y respuesta tardía al salir', async () => {
  let resolver;
  let primera = true;
  const obtener = mock.fn(async () => {
    if (!resolver && primera) {
      primera = false;
      throw { code: 'ERR_NETWORK' };
    }
    return new Promise((r) => {
      resolver = r;
    });
  });
  const h = montar(obtener);
  h.pantalla();
  h.efectos();
  await ciclo();
  nodos(h.pantalla())
    .find((n) => n.props.title === 'Reintentar')
    .props.onPress();
  h.pantalla();
  h.efectos();
  await ciclo();
  h.enfocar(false);
  h.pantalla();
  h.efectos();
  assert.equal(obtener.mock.calls[1].arguments[0].signal.aborted, true);
  const cambios = h.cambios();
  resolver([{ id: 99 }]);
  await ciclo();
  assert.equal(h.cambios(), cambios);
  h.desmontar();
});
