/**
 * Prueba de integración con el backend real para Q-14.
 *
 * Uso:
 *   VIRTU_USER=... VIRTU_PASS=... node scripts/verificar-api-q14.cjs
 *
 * Las credenciales se leen del entorno y nunca se imprimen. No se versionan cuentas
 * ni tokens. Solo marca una lección si el backend la informa PENDIENTE y sin
 * cuestionario; nunca fuerza el estado de una lección evaluada.
 */

const BASE_URL = process.env.API_BASE_URL?.trim() || 'https://backend-virtu.onrender.com/api';

async function pedir(path, options = {}) {
  const respuesta = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const texto = await respuesta.text();
  let cuerpo;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    cuerpo = texto;
  }
  return { status: respuesta.status, cuerpo };
}

function fallar(mensaje) {
  console.error(`FAIL: ${mensaje}`);
  process.exitCode = 1;
}

(async () => {
  const usuario = process.env.VIRTU_USER;
  const contrasena = process.env.VIRTU_PASS;
  if (!usuario || !contrasena) {
    fallar('Faltan VIRTU_USER o VIRTU_PASS en el entorno.');
    return;
  }

  const login = await pedir('/auth/login', {
    method: 'POST',
    body: { username: usuario, password: contrasena },
  });
  if (login.status !== 200) {
    fallar(`POST /auth/login respondió ${login.status}.`);
    return;
  }
  const token = login.cuerpo?.data?.token;
  if (typeof token !== 'string' || !token) {
    fallar('La API no devolvió un token de sesión.');
    return;
  }
  console.log('PASS: autenticación real (token no impreso)');
  const auth = { Authorization: `Bearer ${token}` };

  const contenidos = await pedir('/contenidos/quimica', { headers: auth });
  if (contenidos.status !== 200) {
    fallar(`GET /contenidos/quimica respondió ${contenidos.status}.`);
    return;
  }
  const datos = contenidos.cuerpo?.data;
  if (!datos || !Array.isArray(datos.unidades)) {
    fallar('GET /contenidos/quimica no devolvió { data: { unidades: [] } }.');
    return;
  }
  const lecciones = datos.unidades.flatMap((unidad) => unidad.lecciones ?? []);
  console.log(`INFO: ${datos.unidades.length} unidad(es), ${lecciones.length} lección(es).`);

  if (lecciones.length === 0) {
    console.log('PASS: estado vacío real confirmado; no se inventan datos académicos.');
    return;
  }

  const estados = new Set(lecciones.map((leccion) => leccion.estado));
  if (![...estados].every((estado) => estado === 'PENDIENTE' || estado === 'ESTUDIADO')) {
    fallar(`El listado devolvió estados no reconocidos: ${[...estados].join(', ')}.`);
    return;
  }
  console.log('PASS: estados de lección PENDIENTE/ESTUDIADO informados por el servidor');

  const sinCuestionarioPendiente = lecciones.find(
    (leccion) => leccion.tieneCuestionario === false && leccion.estado === 'PENDIENTE',
  );
  if (!sinCuestionarioPendiente) {
    console.log('PASS: no hay lecciones PENDIENTES sin cuestionario; no se modificó el progreso.');
  } else {
    const id = encodeURIComponent(String(sinCuestionarioPendiente.id));
    const marcado = await pedir(`/lecciones/${id}/marcar-estudiado`, {
      method: 'POST',
      headers: auth,
    });
    if (marcado.status !== 200 || marcado.cuerpo?.data?.estado !== 'ESTUDIADO') {
      fallar(`POST /lecciones/${id}/marcar-estudiado no confirmó ESTUDIADO.`);
      return;
    }
    if (String(marcado.cuerpo.data.leccionId) !== String(sinCuestionarioPendiente.id)) {
      fallar('La confirmación de marcado corresponde a otra lección.');
      return;
    }
    console.log('PASS: POST /lecciones/:id/marcar-estudiado confirmó ESTUDIADO');

    const detalle = await pedir(`/lecciones/${id}`, { headers: auth });
    if (detalle.status !== 200 || detalle.cuerpo?.data?.estadoEstudiante !== 'ESTUDIADO') {
      fallar('GET /lecciones/:id no conservó el estado ESTUDIADO.');
      return;
    }
    console.log('PASS: el detalle reconsultado conserva ESTUDIADO');

    const lista = await pedir('/contenidos/quimica', { headers: auth });
    const actualizada = (lista.cuerpo?.data?.unidades ?? [])
      .flatMap((unidad) => unidad.lecciones ?? [])
      .find((leccion) => leccion.id === sinCuestionarioPendiente.id);
    if (lista.status !== 200 || actualizada?.estado !== 'ESTUDIADO') {
      fallar('El listado reconsultado no conservó el estado ESTUDIADO.');
      return;
    }
    console.log('PASS: el listado reconsultado conserva ESTUDIADO');
  }

  let conCuestionario = lecciones.find((leccion) => leccion.tieneCuestionario === true);
  if (!conCuestionario) {
    // El endpoint es transversal a las materias. Si Química no tiene cuestionarios,
    // se busca una lección evaluada en otra materia habilitada sin modificar su estado.
    const materias = await pedir('/contenidos', { headers: auth });
    for (const materia of Array.isArray(materias.cuerpo?.data) ? materias.cuerpo.data : []) {
      if (materia.slug === 'quimica' || materia.estaHabilitado === false) continue;
      const contenido = await pedir(`/contenidos/${encodeURIComponent(materia.slug)}`, {
        headers: auth,
      });
      const candidata = (contenido.cuerpo?.data?.unidades ?? [])
        .flatMap((unidad) => unidad.lecciones ?? [])
        .find((leccion) => leccion.tieneCuestionario === true);
      if (candidata) {
        conCuestionario = candidata;
        break;
      }
    }
  }
  if (!conCuestionario) {
    console.log('INFO: no hay lecciones con cuestionario para comprobar el rechazo.');
  } else {
    const id = encodeURIComponent(String(conCuestionario.id));
    const rechazo = await pedir(`/lecciones/${id}/marcar-estudiado`, {
      method: 'POST',
      headers: auth,
    });
    if (rechazo.status !== 400) {
      fallar(`Una lección con cuestionario respondió ${rechazo.status} en vez de 400.`);
      return;
    }
    console.log('PASS: una lección con cuestionario rechaza el marcado manual con 400');
  }

  const inexistente = await pedir('/lecciones/999999/marcar-estudiado', {
    method: 'POST',
    headers: auth,
  });
  if (inexistente.status !== 404) {
    fallar(`Una lección inexistente respondió ${inexistente.status} en vez de 404.`);
    return;
  }
  console.log('PASS: una lección inexistente responde 404');

  console.log('Todas las pruebas de backend real Q-14 pasaron.');
})().catch((error) => fallar(`Error inesperado: ${error.message}`));
