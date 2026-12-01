# Q-27 — Plan y matriz integral de pruebas

Base auditada: `origin/development`, `dc9a2b28b9a765906731564fc042340f98ab814d`.
Rama de trabajo: `feature/q-27-pruebas-integrales`. Fecha: 2026-12-01.

El usuario confirmó que no hay cuentas de prueba autorizadas ni Android/emulador confirmado.
Solo se permiten pruebas locales, mocks explícitos y GET públicos sin modificar datos reales.
No se usan cuentas publicadas en Swagger ni se realizan POST reales de autenticación o evaluación.

## Auditoría de implementación y accesibilidad

«Accesible» describe la conexión inspeccionada en código; no significa ejecutado en Android.
Entrada real: `index.js` → `App.js` → `src/app/App.jsx` → `AppNavigator`.

| Funcionalidad                   | Clasificación                          | Evidencia de código y límite                                                                                                                |
| ------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Login estudiante/docente        | Implementada y accesible               | `AuthNavigator` registra `LoginScreen`; `authService.signIn` valida los roles. Acceso real pendiente de cuentas.                            |
| Cierre/restauración de sesión   | Implementada y accesible               | `useSession`, `authService`, SecureStore y botón Salir del navegador. Falta comprobación nativa.                                            |
| Contenidos/unidades             | Implementada y accesible               | Inicio → Lecciones → `UnidadesLeccionesScreen` → `contenidosService`.                                                                       |
| Detalle de lección              | Implementada y accesible               | Selección local en `UnidadesLeccionesScreen` monta `LeccionDetalleScreen`; no depende de una ruta inexistente.                              |
| Progreso académico              | Implementada parcialmente              | Q-17 consulta estado al regresar; Q-13 descarta `estadoEstudiante` y no lo muestra. No hay pantalla global de progreso.                     |
| Inicio de cuestionarios Q-15    | No implementada                        | No se encontró servicio/pantalla de inicio en la base ni ramas remotas Q-15.                                                                |
| Cuestionario secuencial Q-16    | Implementada pero no integrada         | Pantalla/controlador existentes; no exportados ni registrados para acceso desde lecciones.                                                  |
| Resultados/aprobación Q-17      | Implementada pero no integrada         | Conexión interna Q-16 → Q-17; falta el propietario real del intento Q-15.                                                                   |
| Glosario independiente          | No implementada                        | Existe contrato backend y normalizador de glosario, pero no una pantalla/consulta accesible de glosario. No confundirlo con catálogo local. |
| Catálogo                        | Implementada y accesible               | Navegador usa `CatalogoConFichaScreen`, fuente local Q-24 de 118 elementos.                                                                 |
| Búsqueda nombre/símbolo         | Implementada y accesible               | Catálogo monta por defecto `BuscadorElementos` y el filtro real, con estado interno.                                                        |
| Fichas químicas                 | Implementada y accesible               | Selección → `FichaElemento` con `elementoId`; servicio local compartido.                                                                    |
| Inicio docente                  | Implementada y accesible               | Rol DOCENTE abre su inicio con botones Lecciones y Catálogo.                                                                                |
| Panel y consultas docentes      | No implementada                        | No hay pantalla ni rutas para cursos, estudiantes o reportes del docente. Contratos existen en Swagger.                                     |
| Operaciones autenticadas reales | No verificable por dependencia externa | Sin cuentas autorizadas; no se reemplaza su evidencia con mocks.                                                                            |

## Convenciones

- Roles: E = estudiante, D = docente, ambos = E/D. Ninguna cuenta real se incluye en el repositorio.
- Estado PASÓ solo tras ejecutar; FALLÓ si se ejecutó y no cumple; BLOQUEADO si falta una
  precondición externa o integración; NO EJECUTADO para trabajo todavía planificado.
- A = ejecución local de código real con transporte/primitivas simulados o datos locales;
  P = HTTP público real, sin autenticación; M = recorrido real manual/dispositivo pendiente.
- El diseño y el resultado de cada caso se unen por ID en las dos tablas siguientes.
- Fuente inicial de evidencias: [Q-27-linea-base.json](evidencias/Q-27-linea-base.json).
  Las evidencias finales y defectos se registrarán en `Q-27-informe-pruebas.md`.

## Diseño de casos locales y HTTP público

| ID  | Funcionalidad / rol                  | Precondiciones                 | Pasos                                                           | Datos de entrada                                             | Resultado esperado                                                            |
| --- | ------------------------------------ | ------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| A00 | Batería global / ambos               | Node y dependencias existentes | Descubrir todos los tests de `src`; ejecutar con loader Node    | Código y datos versionados                                   | Todas las pruebas pasan o cada defecto queda identificado.                    |
| A01 | Login servicio / ambos               | HTTP y SecureStore simulados   | Llamar `signIn` para ambos roles                                | Perfil y token sintéticos aislados                           | Persiste sesión válida y conserva rol recibido.                               |
| A02 | Login negativo / ambos               | Transporte simulado            | Rechazar login o entregar perfil/token inválidos                | HTTP 401; contrato inválido                                  | No guardar sesión; error comprensible.                                        |
| A03 | Restauración/cierre / ambos          | Almacenamiento simulado        | Restaurar con/sin token; limpiar sesión                         | Token sintético; almacenamiento vacío/fallido                | Consultar perfil cuando corresponda; eliminar autorización al salir.          |
| A04 | Cliente HTTP / ambos                 | Adapter Axios simulado         | Solicitudes con token, login y rechazo de sesión                | HTTP 401/403/500 simulados                                   | Inyectar cabecera donde corresponde; notificar rechazo sin duplicar clientes. |
| A05 | Navegación por rol / ambos           | Estado de sesión simulado      | Renderizar navegador con cada rol y sin sesión                  | ESTUDIANTE, DOCENTE, sin sesión                              | Inicio correcto o login; rutas reales del módulo.                             |
| A06 | Acciones de inicio / ambos           | Render JSX aislado             | Pulsar Lecciones y Catálogo                                     | Callbacks de navegación simulados                            | Navegar a las rutas registradas.                                              |
| A07 | Catálogo/búsqueda/borrado / ambos    | Fuente local real              | Abrir catálogo sin props especiales; buscar y limpiar           | `hid`, `na`, `CAR`, vacío                                    | Resultados correctos y recuperación de los 118 registros.                     |
| A08 | Vacíos y errores de catálogo / ambos | Render aislado                 | Buscar ausente; probar colección vacía, carga y error           | `zzzz`, `[]`, loading, error                                 | Distinguir sin coincidencias, sin registros y error.                          |
| A09 | Ficha y selección / ambos            | Fuente local real              | Seleccionar Carbono; abrir ficha por id y probar inexistente    | Id recibido del catálogo; `elem-999` inválido                | Misma identidad/datos; mensaje de no encontrado para inválido.                |
| A10 | Servicios de contenidos / ambos      | HTTP simulado                  | Consultar árbol/detalle y fallos de transporte                  | Payloads sintéticos compatibles; HTTP/red                    | Mapear datos y transmitir ruta, id y errores reales del transporte.           |
| A11 | Cuestionario/resultados / E          | Mocks de Q-16/Q-17 existentes  | Ejecutar suites e integración secuencial → resultados → regreso | Cinco preguntas sintéticas, 3/5, 4/5, doble clic             | Secuencia, aprobación oficial, cierre único y GET fresco; no es E2E real.     |
| A12 | Contrato del catálogo / ambos        | JSON actual versionado         | Ejecutar validación, metadatos, unicidad y opcionales           | Catálogo de 118 elementos                                    | Contrato válido y metadatos coherentes; sin rellenar opcionales.              |
| A13 | Configuración Expo / ambos           | Expo instalado                 | Ejecutar `expo config --type public --json`                     | `app.json` y dependencias locales                            | Configuración de Virtu Química y SDK 58 reconocida.                           |
| A14 | Bundle Android / ambos               | Expo/Metro disponibles         | Exportar bundle Android a directorio temporal                   | Entrada real de la aplicación                                | Bundle compilado sin errores; no equivale a ejecución en dispositivo.         |
| P01 | Swagger / ambos                      | Red pública                    | GET de Swagger embebido                                         | `/docs/swagger-ui-init.js`                                   | HTTP 200 y documento OpenAPI interpretable.                                   |
| P02 | Contratos / ambos                    | Swagger obtenido               | Inspeccionar rutas, métodos y ejemplos pertinentes              | Auth, contenidos, progreso, cuestionarios, glosario, docente | Contratos presentes; sin usar ni conservar credenciales del ejemplo.          |
| P03 | Rechazo de sesión anónima / ambos    | Sin token                      | GET sin Authorization                                           | `/auth/me`                                                   | Rechazo HTTP 401 o 403; no afirmar login correcto.                            |
| P04 | Contenidos anónimos / ambos          | Sin token                      | GET sin Authorization                                           | `/contenidos/quimica`                                        | Rechazo de ruta protegida; sin datos privados.                                |
| P05 | Progreso anónimo / E                 | Sin token                      | GET sin Authorization                                           | `/estudiantes/progreso`                                      | Rechazo de ruta protegida.                                                    |
| P06 | Glosario anónimo / ambos             | Sin token                      | GET sin Authorization                                           | `/glosarios/quimica`                                         | Rechazo de ruta protegida; no confundirlo con consulta autenticada.           |
| P07 | Cursos docentes anónimos / D         | Sin token                      | GET sin Authorization                                           | `/docente/cursos`                                            | Rechazo de ruta protegida.                                                    |
| P08 | Índice de contenidos anónimo / ambos | Sin token                      | GET sin Authorization                                           | `/contenidos`                                                | Rechazo de ruta protegida.                                                    |

## Casos manuales de ambos roles

Todos requieren Android/emulador confirmado y la compilación de la app. Los casos de API
positiva requieren además cuentas de prueba autorizadas; no usar cuentas personales ni las
credenciales de ejemplo de Swagger sin autorización del equipo.

| ID  | Funcionalidad / rol                 | Precondiciones específicas                                              | Pasos                                                           | Datos de entrada                          | Resultado esperado                                                   |
| --- | ----------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------- |
| M01 | Login correcto / E                  | Cuenta E autorizada                                                     | Abrir app; ingresar; enviar                                     | Credenciales fuera del repositorio        | Inicio estudiante confirmado por backend.                            |
| M02 | Login correcto / D                  | Cuenta D autorizada                                                     | Abrir app; ingresar; enviar                                     | Credenciales fuera del repositorio        | Inicio docente confirmado por backend.                               |
| M03 | Contraseña incorrecta / ambos       | Cuentas autorizadas                                                     | Alterar contraseña de prueba y enviar una vez                   | Clave incorrecta, sin registrar su valor  | Error; no abrir sesión ni filtrar información sensible.              |
| M04 | Cierre / ambos                      | Sesión abierta                                                          | Salir y reiniciar app                                           | Sesión de prueba                          | Volver a Login y no restaurar el token eliminado.                    |
| M05 | Restauración / ambos                | Sesión de prueba válida persistida                                      | Cerrar/reabrir app                                              | Token manejado por SecureStore            | Validar `/auth/me` y recuperar rol; error recuperable si no hay red. |
| M06 | Contenidos/unidades / ambos         | Login autorizado                                                        | Inicio → Lecciones                                              | Slug `quimica`                            | Árbol real, o vacío/error claramente distinguido.                    |
| M07 | Detalle de lección / ambos          | Contenidos consultados                                                  | Elegir lección real                                             | Id recibido del árbol, sin inventarlo     | Título, definición y ejemplo del backend.                            |
| M08 | Progreso / E                        | Cuenta e integración de progreso                                        | Consultar progreso y contrastar estado                          | Lecciones reales de la cuenta             | Mostrar estado oficial; no cálculo optimista ficticio.               |
| M09 | Cuestionario de cinco preguntas / E | Q-15 y navegación integradas; cuenta autorizada para modificar progreso | Iniciar intento; responder en orden                             | Ids del backend                           | Cinco preguntas, cuatro alternativas y confirmación por pregunta.    |
| M10 | Respuesta duplicada / E             | Intento de prueba autorizado                                            | Doble toque en envío                                            | Misma selección                           | Una sola solicitud desde la interfaz; respuesta bloqueada.           |
| M11 | Aprobación 4/5 / E                  | Evaluación y cuenta de prueba autorizadas                               | Confirmar respuestas; finalizar una vez                         | Caso preparado por equipo para 4 aciertos | Aprobación y nota oficiales sin recalcular.                          |
| M12 | Reprobación 3/5 / E                 | Evaluación y cuenta de prueba autorizadas                               | Confirmar respuestas; finalizar una vez                         | Caso preparado por equipo para 3 aciertos | Reprobado según backend.                                             |
| M13 | Actualización de progreso / E       | Q-15/detalle conectados y cierre autorizado                             | Regresar desde resultados                                       | Lección del intento                       | Reconsultar y mostrar estado fresco, sin cierre duplicado.           |
| M14 | Glosario / ambos                    | Pantalla/servicio integrados y cuenta autorizada                        | Abrir glosario y consultar                                      | Materia `quimica`                         | Datos del endpoint real, no catálogo local presentado como glosario. |
| M15 | Catálogo y búsqueda / ambos         | Acceso al catálogo                                                      | Buscar nombre y símbolo; limpiar                                | `hid`, `na`, `CAR`, vacío                 | Coincidencias locales correctas; lista completa al borrar.           |
| M16 | Sin coincidencias / ambos           | Catálogo abierto                                                        | Introducir texto ausente                                        | `zzzz`                                    | Mensaje de búsqueda vacía, manteniendo el campo editable.            |
| M17 | Ficha química / ambos               | Catálogo abierto                                                        | Elegir un elemento; volver                                      | Registro existente                        | Ficha del mismo elemento y regreso sin pérdida de navegación.        |
| M18 | Panel docente / D                   | Panel integrado y cuenta D autorizada                                   | Cursos → estudiantes → reporte de lección                       | Ids recibidos de la API                   | Consultas documentadas, datos y permisos correctos.                  |
| M19 | HTTP y pérdida de red / ambos       | Cuenta de prueba y Android                                              | Cortar red al cargar; restaurar; probar sesión inválida         | Conexión controlada, sin JWT en evidencia | Mensajes, reintentos seguros y ninguna confirmación ficticia.        |
| M20 | Android general / ambos             | Dispositivo autorizado                                                  | Abrir, navegar, volver, probar TalkBack y orientación soportada | Modelo/API/Expo Go o build registrados    | Sin crash; controles legibles/accesibles y evidencia real.           |

## Registro inicial de ejecución

Este registro se actualizará con ejecuciones y retesting, preservando la línea base en JSON.
Ningún PASÓ local o con mocks valida por sí mismo el recorrido M correspondiente.

| ID      | Resultado obtenido                                                            | Estado       | Tipo                                     | Evidencia disponible                                      | Defecto/bloqueo                                             |
| ------- | ----------------------------------------------------------------------------- | ------------ | ---------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| A00     | 147 aprobadas, 5 fallidas, 0 omitidas de 152                                  | FALLÓ        | Automatizada local                       | `evidencias/Q-27-linea-base.json`                         | D27-01: expectativas anteriores del catálogo.               |
| A01     | Pendiente de ejecución específica                                             | NO EJECUTADO | Unitaria con mocks                       | Código auditado                                           | —                                                           |
| A02     | Pendiente de ejecución específica                                             | NO EJECUTADO | Unitaria con mocks                       | Código auditado                                           | —                                                           |
| A03     | Pendiente de ejecución específica                                             | NO EJECUTADO | Unitaria con mocks                       | Código auditado                                           | —                                                           |
| A04     | Pendiente de ejecución específica                                             | NO EJECUTADO | Integración Axios con adapter simulado   | Código auditado                                           | —                                                           |
| A05     | Pendiente de render aislado                                                   | NO EJECUTADO | Integración JSX con mocks                | Navegador auditado                                        | —                                                           |
| A06     | Pendiente de render aislado                                                   | NO EJECUTADO | Integración JSX con mocks                | Inicios auditados                                         | —                                                           |
| A07     | Pendiente de render aislado                                                   | NO EJECUTADO | Integración con JSON local real          | Catálogo conectado por código                             | —                                                           |
| A08     | Pendiente de render aislado                                                   | NO EJECUTADO | Integración JSX con mocks                | Estados existentes                                        | —                                                           |
| A09     | Pendiente de render aislado                                                   | NO EJECUTADO | Integración con JSON local real          | Ficha conectada por código                                | —                                                           |
| A10     | Pendiente de ejecución específica                                             | NO EJECUTADO | Servicios reales con transporte simulado | Servicios auditados                                       | —                                                           |
| A11     | Cubierto en batería base; se repetirá el grupo aislado                        | NO EJECUTADO | Integración Q-16/Q-17 con mocks          | Suites existentes                                         | B27-Q15 para recorrido real.                                |
| A12     | Cinco expectativas de subconjunto anterior fallan                             | FALLÓ        | Contrato del catálogo local real         | Línea base y tres archivos de tests                       | D27-01.                                                     |
| A13     | Configuración de Virtu Química, SDK 58 y SecureStore reconocidos              | PASÓ         | CLI local real                           | Línea base JSON                                           | —                                                           |
| A14     | Pendiente de exportación                                                      | NO EJECUTADO | Empaquetado local Android                | CLI disponible                                            | No equivale a Android ejecutado.                            |
| P01     | Pendiente de GET público Q-27                                                 | NO EJECUTADO | HTTP real sin token                      | Configuración backend auditada                            | —                                                           |
| P02     | Pendiente de inspección Q-27                                                  | NO EJECUTADO | Contrato público real                    | Documentación previa no reemplaza ejecución nueva         | —                                                           |
| P03     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| P04     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| P05     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| P06     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| P07     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| P08     | Pendiente de GET anónimo                                                      | NO EJECUTADO | HTTP real negativo                       | —                                                         | —                                                           |
| M01–M20 | Sin cuentas de prueba ni dispositivo autorizado; algunos flujos no integrados | BLOQUEADO    | Manual Android / backend autenticado     | Confirmación expresa del usuario; auditoría de navegación | B27-CUENTAS, B27-ANDROID, B27-Q15, B27-PANEL, B27-GLOSARIO. |

La aprobación del equipo y la recomendación de entrega se decidirán en el informe final.
La aprobación del equipo permanece PENDIENTE hasta una confirmación real.
