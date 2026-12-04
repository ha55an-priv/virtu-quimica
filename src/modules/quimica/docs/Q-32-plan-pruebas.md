# Q-32 — Plan de testing funcional del panel docente

Fecha de preparación: 2026-12-02, America/La_Paz. Base auditada:
`development`, `b689299775a2abbe7c2b22311f2ff13e312ca50c`.
Rama: `feature/q-32-testing-panel-docente`.

## Alcance y recursos

Verificar login docente → cursos asignados → estudiantes del curso → rendimiento por
lección → regreso, contrastando la interfaz con el backend y conservando la información
académica en modo de consulta. La validación completa requiere Q-20, Q-21, Q-22 y Q-31,
conectadas por Q-25. No se incorporan ramas pendientes ni se crean pantallas sustitutas.

No se han confirmado cuentas de prueba autorizadas ni Android/emulador autorizado.
Por tanto, no se utilizan cuentas de Swagger, credenciales personales ni sesiones del
equipo. Solo se ejecutan pruebas locales con mocks explícitos y lecturas públicas anónimas.
No se ejecutan los scripts Q-13/Q-14 contra la API: pueden autenticar y modificar progreso.

## Auditoría de la base

| Dependencia   | Evidencia disponible                                                                                                     | Estado verificable                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Q-20, Mateo   | No aparecen servicio, pantalla o ruta de cursos en `src`; no hay PR identificable en la colección consultada             | No integrada en esta base; trabajo externo no confirmado                           |
| Q-21, Mateo   | No aparecen servicio, pantalla o ruta de estudiantes por curso                                                           | No integrada en esta base; trabajo externo no confirmado                           |
| Q-22, Hassan  | [PR #20](https://github.com/ha55an-priv/virtu-quimica/pull/20), fusionado; `RendimientoEstudianteScreen` y servicio real | Implementada y registrada solo para DOCENTE; falta acceso desde cursos/estudiantes |
| Q-25, Hassan  | Registro de Q-22 en `AppNavigator`, pero inicio docente solo ofrece Lecciones y Catálogo                                 | Recorrido del panel no integrado; no se identificó PR de Q-25                      |
| Q-31, Randall | Sin PR identificable ni evidencia de población académica verificable en el repositorio                                   | No confirmada; no se puede inferir el contenido del backend sin sesión             |

También están fusionados Q-16/Q-17 y Q-14 (PR #21). Permanecen abiertos Q-27 (PR #19)
y progreso global Q-14b (PR #22). Q-27 no forma parte de esta base: sus cinco correcciones
del catálogo no se importan. La colección REST de PR se consultó sin filtro de autor,
pues la búsqueda inicial no devolvía las entregas de otros integrantes.

`authService` valida el rol retornado y conserva la sesión en SecureStore. El cliente
Axios compartido inyecta el token y notifica rechazos. `AppNavigator` registra Rendimiento
solo para DOCENTE, pero registrar una ruta no demuestra que sea alcanzable desde el inicio.
`RendimientoEstudianteScreen` exige `cursoId` y `estudianteId`, permite elegir una lección
mediante el selector real de contenidos y presenta un reporte de solo lectura.

## Contratos públicos consultados

Fuente: [Swagger de Virtu](https://backend-virtu.onrender.com/docs/), documento embebido
en `/docs/swagger-ui-init.js`, OpenAPI 3.0.3, API 1.2.0. Base configurada:
`https://backend-virtu.onrender.com/api`. La evidencia conserva estructura y tipos,
sin valores de ejemplos, credenciales o datos personales.

| Método y ruta relativa a `/api`                                 | Contrato relevante                                                                                                           |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| POST `/auth/login`                                              | `username`, `password`; respuesta `data.token` y `data.usuario`. No ejecutado realmente                                      |
| GET `/auth/me`                                                  | Perfil de sesión; protegido por Bearer                                                                                       |
| GET `/docente/cursos`                                           | `data` es array: `id`, `nombre`, `colegio`, `totalEstudiantes`                                                               |
| GET `/docente/cursos/{cursoId}/estudiantes`                     | `data.curso`, `totalEstudiantes`, `estudiantes[]`; cada registro usa `estudianteId`, no asumir `id`                          |
| GET `/docente/estudiantes/{estudianteId}/lecciones/{leccionId}` | `data.estudiante`, `leccion`, `estadoLeccion`, `notaVigente`, `aprobado`, aciertos/desaciertos, fecha y detalle de preguntas |
| GET `/contenidos/{slug}`                                        | Para `quimica`, unidades y lecciones que alimentan el selector existente                                                     |

El servicio Q-22 envía únicamente estudiante y lección. `cursoId` es contexto de navegación,
no un parámetro adicional del reporte. La autorización de pertenencia corresponde al backend.
Swagger no confirma la respuesta real para un estudiante sin actividad: los casos locales
`204`, `success/data:null` y `{}` prueban tolerancia del cliente y no certifican el servidor.
Un rechazo anónimo 401/403 no valida permisos de un docente autenticado.

## Convenciones y ejecución

- PASÓ: ejecutado y conforme. FALLÓ: ejecutado y disconforme. BLOQUEADO: falta una
  precondición o integración. NO EJECUTADO: preparado, todavía sin ejecución.
- A: pruebas locales de módulos/componentes reales con transporte, almacenamiento,
  hooks y primitivas nativas simulados; no son Android ni E2E autenticadas.
- P: lectura HTTP pública real o inspección de su contrato. M: prueba manual real.
- Los grupos de matriz no equivalen al número de tests de Node. Un grupo puede reunir varios tests.
- Evidencia inicial: 182 tests de la base, 177 aprobados y cinco fallidos del catálogo.

## Matriz local y pública

Todos los A requieren Node y dependencias ya instaladas; los P requieren red pública.
Los resultados se actualizan únicamente después de ejecutar.

| ID  | Precondiciones y pasos                                                  | Resultado esperado                                                        | Resultado obtenido                                                       | Estado | Evidencia                                         |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------ | ------------------------------------------------- |
| A01 | Login real con Axios/SecureStore simulados; recibir DOCENTE             | Persistir sesión y conservar rol recibido                                 | Login DOCENTE sintético aceptado; rol y almacenamiento conservados       | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A02 | Formulario real; enviar vacíos y credenciales sintéticas rechazadas     | Mensaje de validación/401, sin sesión exitosa                             | Vacío y 401 muestran mensajes; sin sesión persistida                     | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A03 | Render aislado de navegación con DOCENTE y ESTUDIANTE                   | Rendimiento registrado solo para DOCENTE y rol transmitido                | Registro real solo DOCENTE y rol/contexto transmitidos                   | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A04 | Abrir Q-22 con contexto inválido o rol ajeno                            | Rechazo sin consulta académica                                            | Roles/contextos inválidos rechazados sin GET                             | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A05 | Abrir Q-22 aislada; seleccionar lección y suministrar reporte sintético | Mostrar campos y aprobación recibidos, sin recalcular nota                | Campos y fecha coinciden con fixture; aprobación recibida sin recálculo  | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A06 | Suministrar ausencia de reporte y campos parciales                      | Estado vacío; no inventar progreso, porcentajes o intentos                | 204, null y objeto vacío simulados presentan ausencia sin nota inventada | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A07 | Simular 401/403/404/500, red y timeout; reintentar donde corresponde    | Errores diferenciados; sin reintento de acceso denegado                   | 401/403/404/500, red y timeout diferenciados; reintentos recuperan datos | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A08 | Mantener consultas simuladas pendientes                                 | Indicadores de carga hasta resolver                                       | Carga visible mientras el reporte está pendiente                         | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A09 | Inspeccionar controles y solicitudes en selección/reporte               | Sin edición académica ni POST/PUT/PATCH/DELETE                            | Solo GET académicos y sin campos de edición                              | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A10 | Comprobar consultas y rechazo de reportes de otra identidad             | IDs seleccionados exactos y error para respuesta ajena                    | IDs exactos; respuestas ajenas rechazadas; curso solo contexto           | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A11 | Elegir otra lección o desmontar durante consulta                        | Regresar al selector, cancelar solicitud y no reutilizar reporte anterior | Regreso al selector/desmontaje cancelan y no filtran respuesta tardía    | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| A12 | Selector real: contenido vacío, error y recuperación                    | Vacío/error/carga distinguidos, sin reporte ficticio                      | Selector real distingue carga, vacío, error y recuperación               | PASÓ   | `Q32PanelDocente.test.cjs`; `Q-32-ejecucion.json` |
| P01 | GET público del documento Swagger                                       | 200 y OpenAPI interpretable                                               | 200, OpenAPI 3.0.3/API 1.2.0                                             | PASÓ   | `evidencias/Q-32-backend-publico.json`            |
| P02 | Inspeccionar seis contratos sin usar sus ejemplos de cuentas            | Rutas y formas documentadas disponibles                                   | Seis contratos presentes                                                 | PASÓ   | Misma evidencia, solo formas/tipos                |
| P03 | GET `/api/auth/me` sin token                                            | 401/403, sin `data` privada                                               | 401, sin `data`                                                          | PASÓ   | Misma evidencia                                   |
| P04 | GET `/api/docente/cursos` sin token                                     | 401/403, sin `data` privada                                               | 401, sin `data`                                                          | PASÓ   | Misma evidencia                                   |

## Matriz manual pendiente

Precondición común: Android/emulador autorizado, runtime compatible y cuenta docente de
prueba autorizada. Usar IDs obtenidos del backend para esa cuenta; nunca adivinarlos.
Q-31 debe proporcionar escenarios conocidos sin estudiantes/sin actividad; Q-20/Q-21/Q-25
deben hacer alcanzable el recorrido. Ningún caso manual se sustituye por un mock.

| ID  | Precondiciones adicionales                                    | Pasos                                                         | Resultado esperado                                            | Resultado obtenido                                   | Estado    | Evidencia                      |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------- | --------- | ------------------------------ |
| M01 | Cuenta docente válida                                         | Abrir app, ingresar, enviar                                   | Inicio DOCENTE confirmado por API                             | No ejecutado: sin cuenta/dispositivo autorizados     | BLOQUEADO | Recurso pendiente              |
| M02 | Cuenta autorizada para prueba negativa                        | Enviar una contraseña incorrecta                              | Error, permanecer en Login, sin sesión                        | No ejecutado                                         | BLOQUEADO | Recurso pendiente              |
| M03 | Q-20 y cursos asignados                                       | Abrir Cursos desde el inicio                                  | Solo cursos asignados y datos oficiales                       | No ejecutado: Q-20/Q-25                              | BLOQUEADO | Integración pendiente          |
| M04 | Cuenta de prueba sin cursos                                   | Abrir listado de cursos                                       | Vacío comprensible, sin registros inventados                  | No ejecutado: Q-20/Q-31                              | BLOQUEADO | Datos/integración pendientes   |
| M05 | Q-20/Q-21 conectadas                                          | Seleccionar curso con ID real                                 | Abrir sus estudiantes con el `cursoId` correcto               | No ejecutado                                         | BLOQUEADO | Integración pendiente          |
| M06 | Curso con estudiantes de prueba                               | Consultar listado                                             | Mostrar estudiantes y métricas del curso                      | No ejecutado: Q-21/Q-31                              | BLOQUEADO | Datos/integración pendientes   |
| M07 | Curso sin estudiantes                                         | Seleccionarlo                                                 | Estado vacío, sin error o datos de otro curso                 | No ejecutado                                         | BLOQUEADO | Datos/integración pendientes   |
| M08 | Q-22 alcanzable, estudiante con actividad                     | Elegir estudiante y lección                                   | Reporte oficial, nota/aprobación/detalle correctos            | No ejecutado: acceso completo pendiente              | BLOQUEADO | Cuenta/navegación pendientes   |
| M09 | Estudiante/lección sin actividad confirmados                  | Consultar rendimiento                                         | Representar ausencia según respuesta real, sin nota inventada | No ejecutado; contrato positivo sin confirmar        | BLOQUEADO | Datos/backend pendientes       |
| M10 | Cuenta y permiso para pruebas de red                          | Cortar red y provocar errores de consulta de forma controlada | Error claro y recuperación; no editar datos                   | No ejecutado                                         | BLOQUEADO | Android/backend pendientes     |
| M11 | Red controlada                                                | Observar cursos, estudiantes y reporte mientras cargan        | Indicadores visibles, sin estados vacíos prematuros           | No ejecutado                                         | BLOQUEADO | Android/integración pendientes |
| M12 | Recorrido integrado, captura de métodos sin cuerpos sensibles | Consultar todas las vistas; revisar controles y solicitudes   | Sin edición académica ni operaciones de escritura             | No ejecutado                                         | BLOQUEADO | Integración/backend pendientes |
| M13 | Cuenta e IDs autorizados, snapshot estable                    | Comparar cada vista con GET del mismo contexto y momento      | Cursos, estudiantes, nota, estado y detalle coinciden         | No ejecutado; solo equivalencia con mocks disponible | BLOQUEADO | Evidencia real pendiente       |
| M14 | Recorrido abierto                                             | Regresar de rendimiento a estudiantes, cursos e inicio        | Contexto correcto; no mostrar reporte de otro estudiante      | No ejecutado                                         | BLOQUEADO | Android/integración pendientes |
| M15 | Cuenta ESTUDIANTE autorizada                                  | Abrir app e inspeccionar accesos docentes                     | Sin acceso al panel; API aplica autorización                  | No ejecutado                                         | BLOQUEADO | Cuenta/Android pendientes      |
| M16 | Datos y permiso explícito para prueba de autorización         | Consultar contexto ajeno preparado por el equipo              | Backend deniega acceso sin exponer información                | No ejecutado; no se enumeran IDs                     | BLOQUEADO | Autorización/datos pendientes  |

## Criterios de aceptación y cierre

El recorrido completo y la comparación real con el backend permanecen BLOQUEADOS.
La lectura y los estados de Q-22 podrán comprobarse localmente, sin afirmar permisos reales
del servidor. Los defectos comprobados se preparan con ID BUG-XX, severidad, reproducción,
esperado/obtenido y evidencia. Registrar en Trello y obtener aprobación del equipo sigue
pendiente: no se ha creado ninguna tarjeta ni adjuntado capturas Android.

Resultados finales y comandos de reproducción: [Q-32-informe-testing.md](Q-32-informe-testing.md).
