# Q-27 — Informe de pruebas integrales

Fecha: 2026-12-01. Rama: `feature/q-27-pruebas-integrales`.
Base: `origin/development`, `dc9a2b28b9a765906731564fc042340f98ab814d`.
**Estado: entrega de evidencias parciales; Q-27 no está completada. Aprobación del equipo PENDIENTE.**

## 1. Objetivo

Evaluar la versión actual de Virtu Química, comprobar las conexiones reales entre módulos,
reproducir defectos, corregir los seguros dentro del alcance y separar evidencia ejecutada
de casos que requieren cuentas o dispositivos todavía no autorizados.

## 2. Alcance

Auditoría de autenticación, navegación por rol, contenidos, detalle de lecciones, progreso,
cuestionarios Q-16/Q-17, glosario, catálogo/búsqueda/fichas y panel docente. Los PR #17 y #18
se verificaron fusionados a `development`; esto no vuelve accesibles automáticamente sus pantallas.

Se ejecutaron pruebas locales, integración con mocks, GET públicos/anónimos reales y
empaquetado Android. No se ejecutaron login real, lecturas autenticadas, escrituras de
evaluación/progreso ni la aplicación en un Android/emulador.

## 3. Entorno utilizado

Windows, PowerShell, Node `24.20.0`, npm `11.19.0`, Expo `58.0.23`, React `19.3.0`, React Native
`0.88.1`, Axios `1.21.0`, React Navigation `7.5.1`. Se utilizaron dependencias ya instaladas;
no se cambió `package.json`, el lockfile ni la configuración compartida.

Backend configurado: `https://backend-virtu.onrender.com/api`. El usuario confirmó que no hay
cuentas de prueba autorizadas ni Android/emulador confirmado. ADB no está en PATH y no hay
SDK Android configurado mediante variables de entorno. No se buscaron ni reutilizaron cuentas
personales o credenciales de ejemplo publicadas en Swagger.

## 4. Estrategia y naturaleza de la evidencia

1. Medir `development` antes de cambiar pruebas; conservar [línea base](evidencias/Q-27-linea-base.json).
2. Inspeccionar entrada, exports y rutas; preparar [matriz con diseño y resultados](Q-27-plan-pruebas.md).
3. Ejecutar módulos reales con mocks de transporte, SecureStore y primitivas nativas donde
   no hay recursos autorizados. No confundir render aislado con React Native ejecutado en Android.
4. Consultar Swagger y solo GET anónimos confirmados por su contrato, sin registrar cuerpos
   privados, cuentas, contraseñas o tokens.
5. Reproducir y corregir falsos negativos de catálogo; repetir archivos afectados y toda la batería.
6. Comprobar formato/lint afectados, diferencias contra la base, bundle y ausencia de secretos.

El harness de JSX aísla hooks para probar eventos y flujo de datos; no reproduce el ciclo de
vida nativo, persistencia real, TalkBack, tiempos de red ni comportamiento del teclado Android.

## 5. Matriz de resultados

La matriz contiene **43 casos/grupos**: **23 PASÓ, 0 FALLÓ, 20 BLOQUEADOS, 0 NO EJECUTADOS**.
Cada caso contiene rol, precondiciones, pasos, datos, expectativa y su registro de ejecución
unidos por ID. Los veinte M01–M20 son casos manuales bloqueados, no tests omitidos por Node.

Estos totales no deben sumarse al número de tests automatizados: un caso de matriz puede
agrupar varias pruebas. Los casos locales con mocks no sustituyen sus equivalentes manuales.

Resultado resumido: [Q-27-ejecucion-final.json](evidencias/Q-27-ejecucion-final.json).

## 6. Pruebas automatizadas

| Medición                                                 | Total | Aprobadas | Fallidas | Omitidas |
| -------------------------------------------------------- | ----- | --------- | -------- | -------- |
| Base `development` antes de Q-27                         | 152   | 147       | 5        | 0        |
| Nuevas Q-27: integración de aplicación con mocks         | 19    | 19        | 0        | 0        |
| Nuevas Q-27: verificador público con transporte simulado | 9     | 9         | 0        | 0        |
| Retest de los tres archivos de catálogo corregidos       | 25    | 25        | 0        | 0        |
| Batería completa final, incluyendo regresiones Q-16/Q-17 | 180   | 180       | 0        | 0        |

Las filas de retest son subconjuntos del total final, no pruebas adicionales. Las suites
previas de Q-16 (40) y Q-17 (45) quedan incluidas y pasan. Se descubrieron todos los archivos
de prueba de `src`, incluyendo los CJS que ejecutan aserciones directas; los totales son los
reportados por Node Test Runner.

Reproducción en PowerShell desde la raíz:

```powershell
$q27Tests = @(rg --files src -g '*.test.mjs' -g '*.test.cjs' -g '*.test.js')
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test @q27Tests
```

Las pruebas nuevas ejecutan los servicios, cliente Axios, pantallas y navegación reales con
dependencias externas simuladas. Comprueban ambos roles, login inválido, restauración/cierre,
rechazo de sesión, acciones de inicio, 118 registros locales, búsqueda y limpieza, estados
vacíos/error, selección → ficha → regreso y contenidos → selección → detalle.

### Lint y formato

- Línea base nueva medida: **7581 errores**, 0 advertencias; no se reutilizó el número histórico 5313.
- Resultado final: **7293 errores**, 0 advertencias, **0 diagnósticos introducidos**.
- Desglose final: 7243 de `prettier/prettier`, 49 de `import/no-unresolved` y uno de
  `react-hooks/set-state-in-effect`. La reducción de 288 corresponde al formato de archivos
  de pruebas corregidos, no a cambios masivos en código ajeno.
- ESLint con cero advertencias y Prettier de los archivos afectados pasan. El lint global
  **sigue fallando** y debe tratarse de forma coordinada. No se ejecutó `--fix` o formato global.
- `git diff origin/development...HEAD --check` sin errores de espacios.

La diferencia respecto de 5313 depende del checkout actual y sus finales de línea/configuración;
la evidencia vinculante es el JSON medido en esta base, no el reporte histórico.

## 7. Pruebas contra backend

Ejecución real sin token: [Q-27-backend-publico.json](evidencias/Q-27-backend-publico.json).
**Ocho verificaciones aprobadas: siete GET y una inspección del contrato obtenido.**

| Caso | Método y ruta                     | Esperado                                                | Obtenido | Validación                                              |
| ---- | --------------------------------- | ------------------------------------------------------- | -------- | ------------------------------------------------------- |
| P01  | GET `/docs/swagger-ui-init.js`    | 200, OpenAPI interpretable                              | 200      | OpenAPI 3.0.3, API 1.2.0.                               |
| P02  | Inspección del documento obtenido | Rutas/métodos y campos del envío de respuesta presentes | Cumple   | Se confirma el contrato publicado; no se realizan POST. |
| P03  | GET `/api/auth/me`                | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |
| P04  | GET `/api/contenidos/quimica`     | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |
| P05  | GET `/api/estudiantes/progreso`   | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |
| P06  | GET `/api/glosarios/quimica`      | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |
| P07  | GET `/api/docente/cursos`         | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |
| P08  | GET `/api/contenidos`             | Rechazo anónimo 401/403                                 | 401      | JSON sin `data` privada.                                |

El script solo acepta el backend configurado o localhost, rechaza credenciales y parámetros
en la URL, no evalúa JavaScript de Swagger, no recibe tokens y no registra cuerpos privados.
Primero confirma cada GET protegido en el contrato. Sus pruebas de seguridad también son mocks,
distintas de la ejecución real guardada en el JSON anterior.

```powershell
node src/modules/quimica/scripts/verificarServiciosQ27.mjs
# --guardar actualiza expresamente la evidencia pública, sin cuentas ni POST.
```

Se inspeccionaron contratos de login, lecciones, progreso, glosario, inicio/respuesta/finalización
de intentos y cursos/estudiantes/reportes docentes. No se inventaron ids ni se consultaron
reportes de estudiantes reales. Un rechazo anónimo correcto no prueba permisos de ambos roles
con sesión, contenidos positivos ni resultados de un cuestionario real: permanecen BLOQUEADOS.

## 8. Android: ejecutado y pendiente

Se leyó la configuración real con `expo config --type public --json` y se exportó el bundle:

```powershell
$env:EXPO_OFFLINE = '1'
$q27BundleDir = Join-Path $env:TEMP 'virtu-quimica-q27-android-export'
node node_modules/expo/bin/cli export --platform android --output-dir $q27BundleDir --no-minify --no-bytecode --max-workers 2
```

Metro empaquetó `index.js`, **896 módulos**, **17 assets** y un bundle JS de **3360376 bytes**.
El nombre, tamaño y SHA-256 del artefacto están en la evidencia final. El artefacto queda en
el directorio temporal local, no en Git. Los avisos de directorio `src/app`/Expo Router y color
de consola no impidieron la exportación. La app usa React Navigation, no se cambió de navegador.

Es una exportación de comprobación sin minificación ni bytecode: **no es un APK, una ejecución
Hermes, una instalación ni una prueba visual en Android**. Tampoco se inició un dispositivo o
emulador sin autorización.

### Procedimiento manual posterior

1. El responsable confirma dispositivo/emulador, versión Android y cuenta de prueba de cada
   rol, con autorización específica si va a modificar respuestas o progreso. No usar cuentas
   personales ni copiar contraseñas/JWT a archivos o comentarios.
2. En la raíz, comprobar `node --version`, `npm.cmd --version` y dependencias del lockfile.
   Si hay que reinstalarlas, usar `npm.cmd ci` con el entorno del equipo; no actualizar SDK
   o dependencias para ocultar incompatibilidades durante la prueba.
3. Ejecutar `npm.cmd start`. Abrir con Expo Go compatible con SDK 58 o el build que confirme el
   equipo. En teléfono, usar la misma red y escanear el QR; en emulador autorizado, comprobar
   `adb devices` y pulsar `a` en Expo. Si no hay runtime compatible, registrar el bloqueo.
4. Ejecutar M01–M07 y M15–M17 con las cuentas autorizadas. Para repetir M04/M05, salir o cerrar
   y reabrir realmente la app según el caso; un render de Node no comprueba persistencia nativa.
5. Ejecutar M08–M14 y M18 únicamente cuando existan sus pantallas/servicios y los permisos
   necesarios. No crear una pantalla ficticia o confirmar un resultado simulado para cerrar casos.
6. En M19, controlar la conexión desde Android; restaurarla y comprobar mensajes/reintentos.
   En cuestionarios, no repetir manualmente un POST incierto sin reconciliar el intento con backend.
7. Capturar evidencia real sin campos de contraseña visibles, tokens ni datos personales.
   Puede usarse la captura del teléfono. Con ADB autorizado: `adb shell screencap -p /sdcard/q27-caso.png`
   y `adb pull /sdcard/q27-caso.png <directorio-local-de-evidencias>`. Revisar antes de versionar.
8. Registrar ID, fecha, responsable, commit/build, alias de dispositivo, Android, runtime,
   rol sin credenciales, pasos, resultado observado, estado, ruta de captura y defecto.
   Repetir después de cada corrección y pedir revisión real del equipo.

### Registro para completar con evidencia real

| Caso                               | Fecha/responsable | Commit/build | Dispositivo/Android/runtime | Resultado observado     | Estado    | Evidencia/defecto                                |
| ---------------------------------- | ----------------- | ------------ | --------------------------- | ----------------------- | --------- | ------------------------------------------------ |
| M01–M20, completar individualmente | PENDIENTE         | PENDIENTE    | Sin dispositivo autorizado  | No ejecutado en Android | BLOQUEADO | Sin capturas ni aprobación; no inventar valores. |

Documentación utilizada para los comandos: [Expo CLI](https://docs.expo.dev/more/expo-cli/).

## 9. Defectos identificados

| ID     | Severidad | Hallazgo                                                                                                                                         | Estado                                              |
| ------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| D27-01 | Medio     | Cinco falsos negativos del catálogo por expectativas de diez elementos, metadatos anteriores y ejemplos opcionales exigidos fuera de su dominio. | CORREGIDO y repetido.                               |
| D27-02 | Medio     | Lint global falla en archivos existentes: formato, imports y una regla de hooks.                                                                 | ABIERTO; 7293 errores finales, ninguno introducido. |

**No se confirmó un defecto crítico en el alcance ejecutado.** Esto no certifica ausencia de
críticos en login nativo, autorización por roles, evaluación, progreso o panel que no pudieron
probarse con cuentas y dispositivos reales. Esas carencias se clasifican como bloqueos y
funcionalidades pendientes, no como defectos ficticios corregidos por Q-27.

## 10. Corrección y retesting

D27-01 se reprodujo en `development`: `118 !== 10`, referencia inexistente para Ne,
`true !== false` en alcance y ejemplo opcional supuesto para todos los elementos restantes.
Se corrigieron solo tres archivos de pruebas, conservando el catálogo y los contratos públicos:

- Cobertura de números atómicos 1–118, sin huecos ni duplicados, y validación de contrato.
- Las diez referencias independientes existentes se conservan y contrastan en su propio dominio,
  también por nombre/clasificación; no se presentan como referencia científica de los otros 108.
- Metadatos coherentes con la colección completa actual y opcionales ausentes sin valores inventados.

Resultado: 25/25 pruebas afectadas y 180/180 de regresión. La línea base no se sobrescribió;
el cambio está separado en `fix(q-27): actualizar pruebas al catalogo de 118 elementos`.
No se modificó código de aplicación, datos de producción o lógica de compañeros para ocultar fallos.

## 11. Limitaciones

- Sin cuentas autorizadas: login real, permisos por rol, lecturas positivas y escrituras de
  evaluación/progreso BLOQUEADOS. No se reutilizan credenciales publicadas en Swagger.
- Sin Android autorizado: interacción nativa, persistencia real, accesibilidad y red física BLOQUEADAS.
- Q-15 no disponible; Q-16/Q-17 solo tienen integración interna, sin acceso desde lecciones.
- Progreso visible, glosario independiente y panel docente carecen de integración/pantallas.
- La fuente local contiene 118 registros, pero su metadata mantiene el contraste manual IUPAC
  PENDIENTE. Las pruebas de contrato no certifican todos los datos científicos o textos educativos.

## 12. Riesgos pendientes

Prioridad alta: completar las integraciones anteriores, obtener cuentas de prueba y verificar
el recorrido nativo y la autorización de ambos roles antes de aprobar una entrega integral.
Coordinar la recuperación de intentos inciertos y la gestión del tiempo con Q-15/backend.
Resolver el lint global por sus responsables sin reformateo indiscriminado. Contrastar los
datos educativos y registrar responsable/fecha reales antes de declararlos revisados.

## 13. Criterios de aceptación

| Criterio                                     | Estado                                                                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Funcionalidades principales tienen evidencia | PARCIAL: evidencia automatizada, datos locales, GET anónimos y bundle; faltan flujos autenticados/nativos y funciones no integradas.               |
| Errores críticos resueltos                   | PENDIENTE de validación real. Ninguno confirmado en lo ejecutado; no se garantiza su ausencia en casos bloqueados.                                 |
| Datos reales o limitaciones documentadas     | CUBIERTO en este informe: catálogo local y HTTP públicos reales, mocks diferenciados y bloqueos explícitos. No certifica los positivos pendientes. |
| El equipo aprueba la candidata               | PENDIENTE. No hubo confirmación real de aprobación.                                                                                                |

## 14. Recomendación

**No recomendar la aprobación final de la versión candidata a entrega integral todavía.**
La evidencia local mejoró y la batería automatizada está verde, pero veinte casos reales están
bloqueados, hay integraciones pendientes, lint global abierto y falta aprobación del equipo.
Sí corresponde revisar técnicamente los commits y coordinar las pruebas manuales del plan.
No se declara Q-27 terminada ni se hizo push, PR o merge.

Registro de IA: [Q-27-registro-ia.md](Q-27-registro-ia.md). Historial de cambios:
`git log origin/development..HEAD --oneline`.
