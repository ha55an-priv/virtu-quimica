import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { API_BASE_URL } from '../../../config/apiConfig.js';

const lecturas = [
  ['P03', '/auth/me'],
  ['P04', '/contenidos/quimica'],
  ['P05', '/estudiantes/progreso'],
  ['P06', '/glosarios/quimica'],
  ['P07', '/docente/cursos'],
  ['P08', '/contenidos'],
];
const contratos = [
  ['/auth/login', 'post'],
  ['/auth/me', 'get'],
  ['/contenidos', 'get'],
  ['/contenidos/{slug}', 'get'],
  ['/lecciones/{id}', 'get'],
  ['/estudiantes/progreso', 'get'],
  ['/glosarios/{materia}', 'get'],
  ['/cuestionarios/{id}/iniciar', 'post'],
  ['/intentos/{id}/responder', 'post'],
  ['/intentos/{id}/finalizar', 'post'],
  ['/docente/cursos', 'get'],
  ['/docente/cursos/{cursoId}/estudiantes', 'get'],
  ['/docente/estudiantes/{estudianteId}/lecciones/{leccionId}', 'get'],
];

export function validarBasePublica(baseUrl) {
  const base = new URL(baseUrl);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (!local && (base.hostname !== 'backend-virtu.onrender.com' || base.protocol !== 'https:')) ||
    (local && !['http:', 'https:'].includes(base.protocol)) ||
    base.pathname.replace(/\/$/, '') !== '/api'
  ) {
    throw new Error('Base no permitida para la verificación pública Q-27.');
  }
  return base;
}

/** Extrae JSON sin eval/vm: no ejecuta JavaScript ni retiene credenciales de Swagger. */
export function extraerSwagger(texto) {
  const marker = texto.match(/"swaggerDoc"\s*:/);
  if (!marker) throw new Error('No se encontró swaggerDoc.');
  const start = texto.indexOf('{', marker.index + marker[0].length);
  let profundidad = 0,
    comillas = false,
    escape = false;
  for (let i = start; i >= 0 && i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') comillas = false;
    } else if (c === '"') comillas = true;
    else if (c === '{') profundidad++;
    else if (c === '}' && --profundidad === 0) return JSON.parse(texto.slice(start, i + 1));
  }
  throw new Error('Swagger incompleto.');
}

function rutaContrato(ruta) {
  if (ruta === '/contenidos/quimica') return '/contenidos/{slug}';
  if (ruta === '/glosarios/quimica') return '/glosarios/{materia}';
  return ruta;
}
function protegido(spec, operacion) {
  return (operacion?.security ?? spec.security ?? []).some((s) => Object.hasOwn(s, 'BearerAuth'));
}
const caso = (id, estado, datos = {}) => ({ id, estado, ...datos });

/** Solo GET públicos/anónimos. No acepta credenciales, tokens, ids privados ni operaciones de escritura. */
export async function verificarServiciosPublicos({
  baseUrl = API_BASE_URL,
  fetchImpl = fetch,
} = {}) {
  const base = validarBasePublica(baseUrl);
  const reporte = {
    alcance: 'Solo GET sin autenticación. No valida flujos positivos ni modifica datos.',
    baseUrl: base.href,
    ejecutadoEnUtc: new Date().toISOString(),
    pruebas: [],
    contratos: [],
  };
  let spec;
  let swaggerHttp = null;
  const swaggerUrl = new URL('/docs/swagger-ui-init.js', base);
  try {
    const respuesta = await fetchImpl(swaggerUrl, {
      method: 'GET',
      headers: { Accept: 'text/javascript' },
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
    });
    swaggerHttp = respuesta.status;
    if (respuesta.status !== 200)
      reporte.pruebas.push(
        caso('P01', 'FALLÓ', {
          metodo: 'GET',
          ruta: swaggerUrl.pathname,
          http: respuesta.status,
          validacion: 'Se esperaba Swagger público HTTP 200.',
        }),
      );
    else {
      spec = extraerSwagger(await respuesta.text());
      if (!spec.openapi?.startsWith('3.') || !spec.paths)
        throw new Error('Contrato OpenAPI inválido.');
      reporte.pruebas.push(
        caso('P01', 'PASÓ', {
          metodo: 'GET',
          ruta: swaggerUrl.pathname,
          http: 200,
          openapi: spec.openapi,
          version: spec.info?.version ?? null,
        }),
      );
    }
  } catch {
    spec = undefined;
    reporte.pruebas.push(
      caso('P01', swaggerHttp === 200 ? 'FALLÓ' : 'BLOQUEADO', {
        metodo: 'GET',
        ruta: swaggerUrl.pathname,
        http: swaggerHttp,
        validacion: 'No se pudo obtener/interpretar Swagger; no se adivinan contratos.',
      }),
    );
  }
  if (spec) {
    reporte.contratos = contratos.map(([ruta, metodo]) => {
      const operacion = spec.paths[ruta]?.[metodo];
      return {
        ruta,
        metodo: metodo.toUpperCase(),
        presente: Boolean(operacion),
        bearer: protegido(spec, operacion),
        codigosDocumentados: Object.keys(operacion?.responses ?? {}),
        camposCuerpo: operacion?.requestBody?.content?.['application/json']?.schema?.required ?? [],
      };
    });
    const respuesta = spec.paths['/intentos/{id}/responder']?.post;
    const campos = respuesta?.requestBody?.content?.['application/json']?.schema?.required ?? [];
    const valido =
      reporte.contratos.every((c) => c.presente) &&
      campos.includes('preguntaId') &&
      campos.includes('opcionSeleccionadaId');
    reporte.pruebas.push(
      caso('P02', valido ? 'PASÓ' : 'FALLÓ', {
        metodo: 'INSPECCIÓN',
        ruta: '/docs/swagger-ui-init.js',
        http: 200,
        validacion: 'Presencia de rutas/métodos y campos de respuesta; no se ejecutan POST.',
      }),
    );
  } else
    reporte.pruebas.push(
      caso('P02', 'BLOQUEADO', { http: null, validacion: 'Sin especificación disponible.' }),
    );

  const resultados = await Promise.all(
    lecturas.map(async ([id, ruta]) => {
      const operacion = spec?.paths?.[rutaContrato(ruta)]?.get;
      if (!operacion || !protegido(spec, operacion))
        return caso(id, 'BLOQUEADO', {
          metodo: 'GET',
          ruta,
          http: null,
          validacion: 'Ruta GET protegida no confirmada en Swagger; no se consulta.',
        });
      try {
        const respuesta = await fetchImpl(new URL(base.pathname.replace(/\/$/, '') + ruta, base), {
          method: 'GET',
          headers: { Accept: 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(20000),
        });
        let payload = null;
        try {
          payload = await respuesta.json();
        } catch {
          /* Solo registrar forma, nunca cuerpo crudo. */
        }
        const exponeDatos = payload?.data != null;
        const ok = [401, 403].includes(respuesta.status) && !exponeDatos;
        return caso(id, ok ? 'PASÓ' : 'FALLÓ', {
          metodo: 'GET',
          ruta,
          http: respuesta.status,
          json: Boolean(payload && typeof payload === 'object'),
          exponeDatos,
          validacion: 'Se esperaba rechazo anónimo 401/403, sin data.',
        });
      } catch {
        return caso(id, 'BLOQUEADO', {
          metodo: 'GET',
          ruta,
          http: null,
          validacion: 'Red/timeout; no se guarda el error ni información sensible.',
        });
      }
    }),
  );
  reporte.pruebas.push(...resultados);
  return reporte;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const reporte = await verificarServiciosPublicos();
    if (process.argv.includes('--guardar')) {
      const destino = new URL('../docs/evidencias/Q-27-backend-publico.json', import.meta.url);
      await fs.mkdir(new URL('.', destino), { recursive: true });
      await fs.writeFile(destino, JSON.stringify(reporte, null, 2) + '\n');
    }
    console.log(JSON.stringify(reporte, null, 2));
    process.exitCode = reporte.pruebas.some((p) => p.estado === 'FALLÓ')
      ? 1
      : reporte.pruebas.some((p) => p.estado === 'BLOQUEADO')
        ? 2
        : 0;
  } catch {
    console.error(
      'Verificación Q-27 detenida por configuración inválida. No se hicieron operaciones autenticadas.',
    );
    process.exitCode = 2;
  }
}
