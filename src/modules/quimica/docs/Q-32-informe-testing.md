# Q-32 — Informe inicial de testing del panel docente

Fecha: 2026-12-02, America/La_Paz. Rama: `feature/q-32-testing-panel-docente`.
Base: `development`, `b689299775a2abbe7c2b22311f2ff13e312ca50c`.
**Entrega para revisión parcial: el recorrido completo todavía está BLOQUEADO.**

## Funcionalidades comprobadas en código

Se auditó la entrada real de la aplicación, `src/navigation/AppNavigator.jsx`, `useSession`,
`authService`, el cliente Axios y el módulo de Química. No se trabajó sobre la plantilla
`mobile/`, ni se modificaron componentes, servicios o datos de otros integrantes.

| Función                    | Implementación real y accesibilidad                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Login y sesión             | Servicios compartidos, validación de roles y SecureStore. Formulario accesible sin sesión; autenticación real no ejecutada            |
| Inicio DOCENTE             | Accesible tras sesión docente; solo ofrece Lecciones y Catálogo                                                                       |
| Cursos asignados Q-20      | Contrato backend publicado; servicio/pantalla/ruta no encontrados en esta base                                                        |
| Estudiantes por curso Q-21 | Contrato backend publicado; servicio/pantalla/ruta no encontrados                                                                     |
| Rendimiento Q-22           | Servicio y pantalla implementados; ruta registrada solo para DOCENTE. Exige contexto de curso/estudiante y abre selector de lecciones |
| Recorrido integrado Q-25   | Falta enlace inicio → cursos → estudiantes → rendimiento; no se creó un acceso temporal para simular entrega completa                 |
| Datos académicos Q-31      | No confirmados: sin cuenta autorizada no se conoce población, cursos vacíos o estudiantes sin actividad                               |

La pantalla de rendimiento es modular y está registrada, pero no es alcanzable mediante
el recorrido normal del inicio docente. Las pruebas la montan aisladamente con contexto
sintético; eso no representa navegación real desde cursos o estudiantes.

## Estado de dependencias y PR

Se consultó la colección REST completa disponible de PR del repositorio, sin filtro de autor:
22 entradas, dos abiertas. Las referencias se actualizaron con `git fetch origin` y
`development` avanzó únicamente con `git pull --ff-only origin development`.

- **Q-22:** integrada mediante [PR #20](https://github.com/ha55an-priv/virtu-quimica/pull/20),
  merge `ca32c7e`; dependencia de acceso desde Q-20/Q-21 todavía pendiente.
- **Q-20/Q-21:** no integradas en el código auditado; no se identificó PR o rama remota
  de esas tareas. Esto no afirma que los responsables no tengan trabajo local.
- **Q-25:** integración completa del panel pendiente. El registro de Q-22 es solo una parte.
- **Q-31:** no hay evidencia verificable de población académica en los recursos consultados.
  No se declara backend vacío ni datos inexistentes sin consultar con una cuenta autorizada.
- **Q-14:** integrada, [PR #21](https://github.com/ha55an-priv/virtu-quimica/pull/21).
- Abiertas: [Q-27, PR #19](https://github.com/ha55an-priv/virtu-quimica/pull/19) y
  [Q-14b, PR #22](https://github.com/ha55an-priv/virtu-quimica/pull/22). No se importaron sus cambios.

Detalle y snapshot mínimo: [línea base](evidencias/Q-32-linea-base.json).

## Entorno y límites de ejecución

Node 24.20.0, npm 11.19.0, dependencias existentes de React Native/Expo/Axios. No se añadieron
dependencias ni se cambió configuración compartida. No hay cuentas o Android/emulador
autorizados confirmados. No se inició un dispositivo ni se intentó login real.

El helper de pruebas transpila **los módulos y JSX reales** con Babel ya instalado. Simula
hooks, transporte Axios, SecureStore, primitivas nativas y registro de navegación. Conserva
estado por posición/tipo/key y ejecuta limpiezas para comprobar cancelación; no implementa
el planificador de React ni certifica su ciclo nativo, tiempos, persistencia o navegación Android.

Los fixtures contienen IDs y textos sintéticos y un marcador de sesión `cabecera.cuerpo.firma`,
sin credenciales ni JWT reales. La aprobación contradictoria de un fixture es deliberada:
verifica que la interfaz respeta el campo recibido y no lo recalcula con los aciertos.
No se presenta ese fixture como respuesta real o como validación de la regla del backend.

## Pruebas ejecutadas

| Ejecución                                               | Total | Aprobadas | Fallidas | Omitidas |
| ------------------------------------------------------- | ----- | --------- | -------- | -------- |
| Base `development`, antes de Q-32                       | 182   | 177       | 5        | 0        |
| Nuevas Q-32, unitarias/componentes con mocks            | 25    | 25        | 0        | 0        |
| Regresión completa final, incluidas Q-14/Q-16/Q-17/Q-22 | 207   | 202       | 5        | 0        |
| Verificaciones públicas reales, separadas de Node       | 4     | 4         | 0        | 0        |

Los cinco nombres de pruebas fallidas se compararon entre las dos ejecuciones y coinciden
exactamente. **Cero fallos nuevos.** No se omitió, borró o alteró ninguna prueba preexistente.
La batería global devuelve código 1 y permanece fallida; no se presenta como completamente verde.

Las 25 nuevas verifican los grupos A01–A12 del [plan y matriz](Q-32-plan-pruebas.md):
login docente y rechazo, registro por rol, contexto inválido, selección real de contenidos,
equivalencia entre datos suministrados y textos mostrados, notas cero/aprobación oficial,
ausencia de reporte, 401/403/404/500, red/timeout/reintento, carga, lectura con GET sin edición,
IDs exactos, rechazo de identidad ajena, regreso al selector y cancelación/respuesta tardía.

La matriz tiene **32 casos/grupos: 16 PASÓ, 0 FALLÓ, 16 BLOQUEADOS**. Los 16 aprobados
son doce grupos automatizados y cuatro públicos; los dieciséis manuales M01–M16 no se
ejecutaron. Los cinco fallos de la batería general se registran en BUG-01, fuera de esos grupos.
No sumar grupos de matriz al total de tests de Node.

Evidencia resumida y resultados por ID: [Q-32-ejecucion.json](evidencias/Q-32-ejecucion.json).
La línea base permanece separada; los logs locales TAP permiten repetir la comparación,
sin guardar cuerpos de solicitudes o tokens en Git.

## Contratos y verificaciones del backend

Fuente real: [Swagger](https://backend-virtu.onrender.com/docs/), OpenAPI 3.0.3/API 1.2.0.
Se obtuvieron solo tres respuestas HTTP: Swagger 200, `/api/auth/me` 401 y
`/api/docente/cursos` 401; la cuarta verificación es inspección del contrato obtenido.
No se ejecutaron POST ni solicitudes autenticadas. No se enumeraron cursos, estudiantes
o lecciones con IDs inventados.

Se inspeccionaron las rutas de login, sesión, cursos, estudiantes por curso, rendimiento
por estudiante/lección y contenidos por slug. La evidencia conserva exclusivamente rutas,
métodos, códigos, parámetros, campos y tipos de ejemplos; **ningún valor personal o secreto**.
El rechazo sin sesión no certifica el permiso docente o la pertenencia de un estudiante al curso.

Puntos que debe respetar la integración:

- Cursos: `data` es un array. Estudiantes: `data.estudiantes` usa `estudianteId`.
- El reporte Q-22 usa `estudianteId` y `leccionId`, elegida del contenido de Química.
  `cursoId` valida contexto de navegación y no se añade al endpoint del reporte.
- Q-22 presenta `estadoLeccion`, nota/aprobación, aciertos/desaciertos, fecha y detalle.
  No hay porcentaje global o historial de intentos en ese contrato.
- `204`, `data:null` y objeto vacío se simulan para probar estados del cliente; la respuesta
  real sin actividad queda por confirmar con backend y datos autorizados de Q-31.

Evidencia: [Q-32-backend-publico.json](evidencias/Q-32-backend-publico.json).

## Defecto preparado para Trello

**BUG-01 — Pruebas del catálogo mantienen expectativas anteriores a los 118 elementos.**

- Severidad: **media**, defecto de pruebas/regresión; no demuestra un error del catálogo de producción.
- Estado: reproducido en `development` y Q-32; **sin corrección en esta rama**.
- Precondición: checkout de la base indicada y dependencias existentes.
- Reproducción: ejecutar el comando de batería completa de la sección siguiente.
- Esperado: expectativas compatibles con el contrato y alcance actual de 118 elementos.
- Obtenido: cinco fallos por exigir diez registros, comparar registros fuera del subconjunto
  de referencia, `completo:false` y ejemplos opcionales exigidos para todos los demás elementos.
- Archivos: `catalogoElementos.test.mjs`, `integracionCatalogo.test.mjs` y
  `verificacionRfQ09.test.mjs`, dentro de `src/modules/quimica/__tests__/`.
- Evidencia: cinco nombres en la línea base y ejecución final; comparación exacta de fallos.
- Coordinación: la corrección está propuesta en Q-27/PR #19, todavía abierto. Evitar duplicarla
  o incorporarla antes de revisión. Repetir la regresión tras su integración aprobada.
- Tarjeta Trello/adjuntos: **PENDIENTES**. BUG-01 es identificador local listo para registrar,
  no una tarjeta creada. Revisar duplicados y asignar el número definitivo del tablero.

No se confirmaron defectos nuevos del panel en el alcance ejecutado. La ausencia de Q-20,
Q-21, Q-25 y la falta de confirmación de Q-31 se clasifican como dependencias pendientes,
no como fallos ficticios de componentes que todavía no existen.

## Reproducción automatizada y checks

Desde la raíz, en PowerShell:

```powershell
# Q-32: 25 aprobadas, sin red real.
node --test src/modules/quimica/tests/Q32PanelDocente.test.cjs

# Regresión completa: 202 aprobadas y cinco fallos conocidos en esta base.
$q32Tests = @(rg --files src -g '*.test.mjs' -g '*.test.cjs' -g '*.test.js')
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test @q32Tests

# Archivos ejecutables de esta entrega, sin --fix ni formato global.
node node_modules/eslint/bin/eslint.js --max-warnings 0 src/modules/quimica/tests/Q32PanelDocente.test.cjs src/modules/quimica/tests/helpers/q32Harness.cjs
$q32Files = @(git diff --name-only origin/development...HEAD)
node node_modules/prettier/bin/prettier.cjs --check @q32Files
git diff origin/development...HEAD --check
```

Para repetir P01/P02, abrir el Swagger público y contrastar rutas/estructuras de la tabla
del plan. No copiar cuentas o valores de ejemplos. Para P03/P04, ejecutar GET sin cabecera
Authorization y registrar solo estado y presencia/ausencia de `data`, sin cuerpos crudos:

```powershell
@'
(async () => {
  for (const ruta of ['/auth/me', '/docente/cursos']) {
    const r = await fetch('https://backend-virtu.onrender.com/api' + ruta, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20000)
    });
    let p; try { p = await r.json(); } catch {}
    const exponeDatos = p?.data != null;
    console.log(JSON.stringify({ ruta, http: r.status, exponeDatos }));
    if (![401, 403].includes(r.status) || exponeDatos) process.exitCode = 1;
  }
})().catch(() => { console.error('Verificacion no completada por red.'); process.exitCode = 1; });
'@ | node
```

ESLint, Prettier de todos los archivos afectados y `git diff --check` se verifican antes del
último commit. El aviso de Node sobre el tipo de módulos de `package.json` es preexistente;
no se cambió la configuración global para eliminarlo. No se ejecutaron fixes de lint ajenos.

## Ejecución manual posterior en Android

1. Confirmar dispositivo/emulador, versión Android/runtime compatible con el Expo del
   proyecto y cuenta docente autorizada. Obtener también cuenta estudiante para M15 y
   autorización específica para el contexto negativo de M16. No compartir claves o JWT.
2. Integrar Q-20/Q-21/Q-25 aprobadas sobre Q-22 y confirmar los datos de Q-31. Anotar commit
   o build real. No usar una navegación temporal como evidencia del recorrido principal.
3. Iniciar la app desde la raíz con `npm.cmd start` y abrirla en el Android autorizado.
   Si el runtime instalado no es compatible, registrar BLOQUEADO; no cambiar dependencias
   compartidas para forzar la ejecución.
4. Ejecutar M01–M16 uno por uno. Para cada caso registrar fecha, responsable, build,
   dispositivo/runtime, rol, precondiciones, pasos, observado, estado y evidencia.
5. Comparar UI y GET autorizado para el mismo curso/estudiante/lección y momento estable.
   En un entorno de prueba controlado, conservar solo campos académicos necesarios y
   anonimizar identidades. No versionar capturas con nombres, usernames, tokens o contraseñas.
6. Probar regreso, cargas y reintentos en dispositivo. Verificar que las operaciones
   académicas solo consultan; login puede usar POST, pero no debe confundirse con edición.
7. Confirmar con el backend qué significa falta de actividad; no decidir que un 404 equivale
   automáticamente a un estudiante sin progreso. Registrar datos oficiales tal como lleguen.
8. Crear las tarjetas de defectos reales en Trello, adjuntar evidencia revisada, repetir los
   casos corregidos y solicitar la aprobación efectiva del equipo.

| Caso                               | Fecha/responsable | Build/Android/runtime | Resultado               | Estado    | Evidencia                         |
| ---------------------------------- | ----------------- | --------------------- | ----------------------- | --------- | --------------------------------- |
| M01–M16, completar individualmente | PENDIENTE         | PENDIENTE             | No ejecutado en Android | BLOQUEADO | Sin capturas ni confirmación real |

## Criterios de aceptación

| Criterio                              | Estado actual                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Recorrido completo verificado         | BLOQUEADO: cursos/estudiantes/integración, datos, cuentas y Android pendientes                    |
| Datos coinciden con backend           | PARCIAL: contrato consultado y equivalencia con payload simulado; contraste autenticado pendiente |
| Información académica de solo lectura | PARCIAL: Q-22 comprobada localmente sin edición y solo GET; resto del panel/API real pendiente    |
| Carga, vacío y error correctos        | PARCIAL: Q-22 y su selector comprobados con mocks; cursos/estudiantes y Android pendientes        |
| Defectos registrados en Trello        | PENDIENTE: BUG-01 preparado, ninguna tarjeta creada                                               |

**Q-32 queda preparada para revisión parcial, no para aprobación funcional integral.**
La aprobación del equipo sigue PENDIENTE. No se hizo push, PR, merge ni modificación de
`produccion`. Registro de asistencia: [Q-32-registro-ia.md](Q-32-registro-ia.md).
