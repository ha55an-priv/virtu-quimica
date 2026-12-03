/**
 * Q-33: smoke test de autenticación/autorización en backend real.
 *
 * PowerShell:
 *   $env:Q33_STUDENT_USER='...'; $env:Q33_STUDENT_PASS='...'
 *   $env:Q33_TEACHER_USER='...'; $env:Q33_TEACHER_PASS='...'
 *   node scripts/verificar-api-q33.cjs
 *
 * Solo inicia/cierra autenticación y ejecuta GET. No modifica contenido académico.
 * No imprime usuarios, contraseñas, tokens ni cuerpos completos de respuestas.
 */

const BASE_URL = process.env.API_BASE_URL?.trim() || 'https://backend-virtu.onrender.com/api';

async function request(path, { method = 'GET', body, token } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    // Solo se usa status cuando una respuesta no es JSON.
  }
  return { status: response.status, json };
}

let fallos = 0;
function comprobar(nombre, correcto, detalle) {
  console.log(`${correcto ? 'PASS' : 'FAIL'} ${nombre}: ${detalle}`);
  if (!correcto) fallos++;
}

async function login(nombre, password, rolEsperado, etiqueta) {
  const response = await request('/auth/login', {
    method: 'POST',
    body: { username: nombre, password },
  });
  const token = response.json?.data?.token;
  const rol = response.json?.data?.usuario?.rol;
  const correcto =
    response.status === 200 && typeof token === 'string' && token.length > 0 && rol === rolEsperado;
  comprobar(
    `${etiqueta}: login`,
    correcto,
    `HTTP ${response.status}; rol ${rol ?? 'no informado'}`,
  );
  return correcto ? token : null;
}

async function main() {
  const campos = [
    process.env.Q33_STUDENT_USER,
    process.env.Q33_STUDENT_PASS,
    process.env.Q33_TEACHER_USER,
    process.env.Q33_TEACHER_PASS,
  ];
  if (campos.some((valor) => !valor)) {
    console.error('Faltan variables Q33_* requeridas; no se inició ninguna solicitud.');
    process.exitCode = 2;
    return;
  }

  const estudianteToken = await login(
    process.env.Q33_STUDENT_USER,
    process.env.Q33_STUDENT_PASS,
    'ESTUDIANTE',
    'ESTUDIANTE',
  );
  const docenteToken = await login(
    process.env.Q33_TEACHER_USER,
    process.env.Q33_TEACHER_PASS,
    'DOCENTE',
    'DOCENTE',
  );

  const incorrecto = await request('/auth/login', {
    method: 'POST',
    body: {
      username: process.env.Q33_STUDENT_USER,
      password: `${process.env.Q33_STUDENT_PASS}-incorrecta`,
    },
  });
  comprobar('credenciales incorrectas', incorrecto.status === 401, `HTTP ${incorrecto.status}`);

  if (estudianteToken) {
    const identidad = await request('/auth/me', { token: estudianteToken });
    comprobar(
      'ESTUDIANTE: restauración/identidad',
      identidad.status === 200 && identidad.json?.data?.rol === 'ESTUDIANTE',
      `GET /auth/me HTTP ${identidad.status}; rol ${identidad.json?.data?.rol ?? 'no informado'}`,
    );
    const progreso = await request('/estudiantes/progreso', { token: estudianteToken });
    comprobar(
      'ESTUDIANTE: endpoint permitido',
      progreso.status === 200,
      `GET /estudiantes/progreso HTTP ${progreso.status}`,
    );
    const panel = await request('/docente/cursos', { token: estudianteToken });
    comprobar(
      'ESTUDIANTE: panel docente rechazado',
      panel.status === 401 || panel.status === 403,
      `GET /docente/cursos HTTP ${panel.status}`,
    );
  }

  if (docenteToken) {
    const identidad = await request('/auth/me', { token: docenteToken });
    comprobar(
      'DOCENTE: restauración/identidad',
      identidad.status === 200 && identidad.json?.data?.rol === 'DOCENTE',
      `GET /auth/me HTTP ${identidad.status}; rol ${identidad.json?.data?.rol ?? 'no informado'}`,
    );
    const cursos = await request('/docente/cursos', { token: docenteToken });
    comprobar(
      'DOCENTE: endpoint permitido',
      cursos.status === 200,
      `GET /docente/cursos HTTP ${cursos.status}`,
    );
    const progreso = await request('/estudiantes/progreso', { token: docenteToken });
    comprobar(
      'DOCENTE: endpoint de estudiante rechazado',
      progreso.status === 401 || progreso.status === 403,
      `GET /estudiantes/progreso HTTP ${progreso.status}`,
    );
  }

  // clearSession() borra SecureStore y el token en memoria (pruebas automatizadas).
  // La consulta sin Authorization verifica que el backend ya no autoriza esa sesión.
  const sinToken = await request('/docente/cursos');
  comprobar(
    'sesión cerrada/sin token',
    sinToken.status === 401,
    `GET /docente/cursos sin Authorization HTTP ${sinToken.status}`,
  );

  console.log(
    fallos === 0 ? 'Q-33 API: todas las comprobaciones pasaron.' : `Q-33 API: ${fallos} fallo(s).`,
  );
  if (fallos > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Q-33 API: error de red/ejecución (${error.name ?? 'Error'}); detalle omitido.`);
  process.exitCode = 1;
});
