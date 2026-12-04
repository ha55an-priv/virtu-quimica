/**
 * Prueba de integración con el backend real para Q-14b (progreso global).
 *
 * Uso:
 *   VIRTU_USER=... VIRTU_PASS=... node scripts/verificar-api-q14b.cjs
 *
 * Las credenciales se leen del entorno y nunca se imprimen. Solo ejecuta GET:
 * no marca lecciones, no inicia intentos y no modifica el progreso.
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

  const progreso = await pedir('/estudiantes/progreso', { headers: auth });
  if (progreso.status !== 200) {
    fallar(`GET /estudiantes/progreso respondió ${progreso.status}.`);
    return;
  }

  const data = progreso.cuerpo?.data;
  if (progreso.cuerpo?.status !== 'success' || !data || typeof data !== 'object') {
    fallar('GET /estudiantes/progreso no devolvió { status: "success", data: {...} }.');
    return;
  }

  const enteroNoNegativo = (valor) => Number.isSafeInteger(valor) && valor >= 0;
  if (
    !enteroNoNegativo(data.totalLecciones) ||
    !enteroNoNegativo(data.totalEstudiadas) ||
    data.totalEstudiadas > data.totalLecciones
  ) {
    fallar('Los totales de progreso no son enteros coherentes.');
    return;
  }
  console.log(
    `PASS: totales oficiales (${data.totalEstudiadas}/${data.totalLecciones} lecciones estudiadas)`,
  );

  if (
    typeof data.porcentajeGlobal !== 'number' ||
    !Number.isFinite(data.porcentajeGlobal) ||
    data.porcentajeGlobal < 0 ||
    data.porcentajeGlobal > 100
  ) {
    fallar('porcentajeGlobal no es un número entre 0 y 100.');
    return;
  }
  console.log(
    `PASS: porcentajeGlobal oficial ${data.porcentajeGlobal} (calculado por el servidor)`,
  );

  const ids = data.leccionesEstudiadasIds;
  if (!Array.isArray(ids) || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    fallar('leccionesEstudiadasIds no es un arreglo de enteros positivos.');
    return;
  }
  console.log(`PASS: ${ids.length} id(s) de lecciones estudiadas informados por el servidor`);

  const sinToken = await pedir('/estudiantes/progreso');
  if (sinToken.status !== 401) {
    fallar(`Sin token, GET /estudiantes/progreso respondió ${sinToken.status} en vez de 401.`);
    return;
  }
  console.log('PASS: sin token responde 401');

  console.log('Todas las pruebas de backend real Q-14b pasaron.');
})().catch((error) => fallar(`Error inesperado: ${error.message}`));
