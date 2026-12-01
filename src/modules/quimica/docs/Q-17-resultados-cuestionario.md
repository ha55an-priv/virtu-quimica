# Q-17 — Resultados y aprobación del cuestionario

## Estado de la entrega

Base: `development`, commit `59ca5bacd960183976082e8f2eb16ec6a6f437ac`.
Rama: `feature/q-17-resultados-cuestionario`. Revisión: 2026-12-01.

Se implementan servicio, validación, presentación, pantalla y controlador protegido de Q-17.
**Todavía no existe un recorrido de cuestionario accesible desde la aplicación:** Q-15 y Q-16
no se encontraron en los archivos de la base, en las ramas remotas actualizadas ni mediante
búsqueda por sus códigos en títulos de PR del repositorio. No se crean sus pantallas ni se
modifican lecciones, navegación global o módulos compartidos.

La pantalla está conectada al controlador de Q-17 y probada aisladamente. Su conexión con el
dueño real del intento y el detalle de la lección sigue pendiente. No se afirma una prueba
visual en Expo ni una evaluación real completada contra el backend.

## Contrato inspeccionado

Fuente: [Swagger del backend](https://backend-virtu.onrender.com/docs/), especificación embebida
en [swagger-ui-init.js](https://backend-virtu.onrender.com/docs/swagger-ui-init.js), consultada
mediante GET con respuesta HTTP 200 el 2026-12-01. OpenAPI `3.0.3`, Virtu API `1.2.0`.
URL base utilizada por el proyecto: `https://backend-virtu.onrender.com/api`.

La inspección verifica el contrato publicado, **no respuestas autenticadas de una evaluación
real**. La especificación aporta ejemplos y descripciones; no define esquemas de respuesta
con propiedades `required` para estas operaciones. Las comprobaciones de tipos implementadas
son requisitos defensivos del consumidor para mostrar esos ejemplos y detectar desviaciones.

| Operación                                         | Método y ruta relativos a `/api` | Cuerpo                                        | Éxito documentado                                                          |
| ------------------------------------------------- | -------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| Finalizar intento                                 | `POST /intentos/{id}/finalizar`  | No define `requestBody`; se envía sin cuerpo. | `200`, objeto `{ status: 'success', message, data }`.                      |
| Reconsultar lección                               | `GET /lecciones/{id}`            | Ninguno.                                      | `200`, `{ status: 'success', data: { id, ..., estadoEstudiante } }`.       |
| Progreso global, referencia no utilizada por Q-17 | `GET /estudiantes/progreso`      | Ninguno.                                      | `200`, totales, porcentaje global e ids de lecciones estudiadas en `data`. |

Las rutas requieren `BearerAuth`. Se reutilizan exclusivamente `httpClient` y sus
interceptores; no se solicita, almacena ni registra un JWT adicional.

Campos del ejemplo oficial de finalización:

| Campo de `data`     | Ejemplo publicado       | Uso                                                                                    |
| ------------------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `intentoId`         | `3`                     | Debe coincidir con el intento enviado.                                                 |
| `numeroIntento`     | `3`                     | Se conserva si llega; no se calcula.                                                   |
| `aciertos`          | `5`                     | Conteo oficial de respuestas correctas.                                                |
| `totalPreguntas`    | `5`                     | Denominador oficial del conteo.                                                        |
| `calificacion`      | `7`                     | Nota oficial, mostrada sin redondear ni inventar un máximo.                            |
| `aprobado`          | `true`                  | Autoridad sobre el estado de aprobación mostrado.                                      |
| `leccionCompletada` | `true`                  | Información oficial conservada; no sustituye al GET de regreso.                        |
| `unidadCompletada`  | `true`                  | Información oficial conservada.                                                        |
| `fechaEjecucion`    | Fecha ISO en el ejemplo | Se conserva si llega.                                                                  |
| `retroalimentacion` | Arreglo de respuestas   | Desglose recibido: pregunta, opción correcta, opción seleccionada, acierto y solución. |

El ejemplo de retroalimentación usa `preguntaId`, `enunciado`, `opcionSeleccionadaId`,
`opcionSeleccionadaTexto`, `opcionCorrectaId`, `opcionCorrectaTexto`, `acerto` y `solucion`.
Solo incluye una entrada como muestra aunque el total sea cinco: no se recalcula la nota ni
el conteo desde ese arreglo. Si falta el detalle, se indica su ausencia sin inventar respuestas.

`GET /lecciones/{id}` documenta `estadoEstudiante: 'PENDIENTE' | 'ESTUDIADO'` y un error `404`.
El mapper existente de Q-13 descarta ese estado deliberadamente. Por eso Q-17 consulta y
valida la respuesta original sin modificar ese mapper ni usarlo para actualizar progreso.

### Errores y finalización repetida

- Swagger solo documenta `200` para finalizar. No especifica sus errores, la respuesta a un
  segundo POST, ni garantías de idempotencia. No se ha probado un segundo POST real.
- No se iniciaron, respondieron ni finalizaron intentos reales durante esta tarea. No se
  utilizaron credenciales de prueba ni se modificó el progreso de un estudiante.
- El servicio propaga el error Axios original. Los mensajes locales distinguen sesión,
  permisos, recurso ausente, otros códigos HTTP y conexión; eso no implica que esos códigos
  hayan sido confirmados en vivo para esta ruta.
- Si un POST termina con timeout, error de red o una respuesta inválida, su efecto remoto
  puede ser incierto. El controlador bloquea nuevas finalizaciones de ese intento, no crea
  resultados ficticios y permite consultar la lección antes de regresar.
- `GET /cuestionarios/{id}/historial` existe en Swagger, pero no ofrece el mismo detalle de
  resultado que finalizar. La recuperación completa de una finalización incierta queda
  pendiente de acordar con Q-16/backend; no se usa un segundo POST para recuperarla.

## Regla 4/5 y puntaje

La descripción de Swagger establece que al menos cuatro aciertos de cinco aprueban y que el
backend marca automáticamente la lección como `ESTUDIADO`. Las pruebas cubren 0/5 a 5/5.

La interfaz muestra por separado `calificacion`, el conteo `aciertos/totalPreguntas` y el
booleano `aprobado`. No presenta `7/5`, `7/7` ni convierte la nota a porcentaje: el máximo de
la escala no está documentado. Tampoco marca localmente la lección como completada.

Si el booleano oficial contradice la regla 4/5, se conserva y aparece una advertencia para
solicitar revisión. Si el total difiere de cinco, se muestra el denominador real con una
advertencia; no se aplica un umbral local alternativo. Datos imposibles o de tipos inválidos
se rechazan en lugar de convertirse o sustituirse por ceros.

## Uso e integración pendiente

Archivos de producción nuevos:

- [resultadosCuestionarioService.js](../services/resultadosCuestionarioService.js): POST de
  finalización y GET del estado original de lección con el cliente central.
- [resultadoCuestionario.js](../services/resultadoCuestionario.js): validación y presentación
  de datos oficiales, advertencias y retroalimentación.
- [flujoResultadosCuestionario.js](../services/flujoResultadosCuestionario.js): controlador
  observable de un solo intento, con protección de concurrencia y refresco de lección.
- [ResultadosCuestionarioScreen.jsx](../screens/ResultadosCuestionarioScreen.jsx): pantalla
  conectada al controlador mediante `useSyncExternalStore`, y vista aislada exportada para pruebas.

Interfaz que deberá conectar Q-16, después de obtener los ids reales y confirmar las respuestas:

```js
import { crearFlujoResultadosCuestionario } from '../services/flujoResultadosCuestionario';

// Crear una sola vez por intento y conservar la instancia en su propietario.
const flujo = crearFlujoResultadosCuestionario({ intentoId, leccionId });
```

```jsx
import ResultadosCuestionarioScreen from './ResultadosCuestionarioScreen';

<ResultadosCuestionarioScreen
  flujo={flujo}
  onVolver={async (leccionActualizada) => {
    // Puntos de conexión futuros, no funciones existentes del backend:
    // 1. Aplicar leccionActualizada al estado del detalle, incluido estadoEstudiante.
    // 2. Regresar al detalle existente una vez aplicado ese estado.
  }}
/>;
```

El callback recibe exclusivamente la lección obtenida por un GET posterior a la finalización.
No debe ignorarla ni volver a usar el estado previo. Si la consulta falla, se mantienen los
resultados, se muestra el error y no se invoca el callback; el estudiante puede reintentar
solo el GET. El controlador tampoco convierte un `aprobado: true` en `ESTUDIADO`: si el GET
devuelve `PENDIENTE`, ese es el estado que entrega al padre.

La pantalla no crea intentos ni envía peticiones al montarse. La finalización es una acción
explícita, de botón o de `flujo.finalizar()` desde el propietario. Q-16 debe invocarla únicamente
tras su quinta respuesta confirmada o el vencimiento del tiempo, según el flujo oficial;
Q-17 no implementa preguntas, confirmaciones, temporizador ni reglas de inicio.

Requisitos para la integración:

1. Conservar el controlador fuera del ciclo de render de la vista, uno por intento. Al volver
   a montar la pantalla, reutilizar esa instancia; no crear otra para el mismo intento.
2. Si Q-16 ya posee el resultado oficial, entregar `resultadoInicial` al crear el controlador;
   no se volverá a enviar el POST. `intentoYaFinalizado: true` es una señal **local de integración**
   para un intento cuyo cierre ya se conoce aunque falte su resultado; no es un campo inventado
   de la API. En ese caso se muestra ausencia de resultados y también se bloquea el POST.
3. La protección cubre esa instancia durante la sesión. No persiste resultados ni garantiza
   exclusión entre dispositivos o reinicios de la app. El backend debe confirmar su política de
   cierre repetido y Q-16 debe reconciliar intentos ya cerrados antes de crear otro controlador.
4. No pasar el controlador ni callbacks en `route.params`: contienen funciones. El propietario
   del intento debe conservarlos en su estado/contexto y conectar la pantalla con el patrón
   de React Navigation que adopte el equipo. No se instala otro navegador ni se inventan rutas.
5. Adaptar el detalle de Q-15 para consumir el `estadoEstudiante` actualizado. Q-13 actual
   muestra solo contenido y todavía no permite ejecutar este recorrido ni visualizar progreso.

## Verificaciones ejecutadas

Pruebas de Q-17, exclusivamente con mocks:

```bash
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test src/modules/quimica/__tests__/resultadosCuestionario.test.mjs src/modules/quimica/tests/ResultadosCuestionarioScreen.test.cjs
```

Resultado: **45 aprobadas, 0 fallidas**. Se ejecutan los servicios, el validador, el controlador
y el JSX reales. Se simulan el transporte HTTP y las primitivas nativas; no son pruebas visuales
de Android/iOS ni respuestas de un intento real. Se reutilizan Node Test Runner, el loader de
pruebas y Babel ya disponibles. No se agregaron dependencias.

Casos cubiertos: éxito, 0/5 a 5/5, fidelidad a los campos oficiales, escala desconocida,
contradicciones, feedback parcial, contrato inválido, errores HTTP/red, doble pulsación,
intento ya finalizado, ausencia de resultados, refresco antes del regreso y reintento de GET
sin otro POST. Lint y Prettier de los seis archivos de código/pruebas nuevos pasan.

La batería completa del módulo se ejecutó descubriendo los archivos `*.test.mjs` y
`*.test.cjs` con `rg --files src/modules/quimica`. Resultado: **107 aprobadas de 112, 5 fallidas**.
Al ejecutar solo las pruebas ya versionadas en `development`, el resultado es **62 de 67 y
los mismos cinco fallos**, sin cambios en sus archivos o dependencias:

- `catalogoElementos.test.mjs`: espera diez elementos y una tabla de referencia para ese subconjunto.
- `integracionCatalogo.test.mjs`: espera `metadata.completo=false`.
- `verificacionRfQ09.test.mjs`: dos expectativas del subconjunto anterior sobre opcionales y alcance.

La base ahora contiene 118 elementos. No se modifica esa fuente ni se corrigen pruebas ajenas
en Q-17. El lint global (`npm.cmd run lint` en PowerShell) también falla en la base: **5313
errores**, con exactamente los mismos diagnósticos antes y después de Q-17. No hay errores
nuevos. No se ejecuta formato global ni se aplica `--fix` a archivos de compañeros.

`git diff development...HEAD --check` se verificó sin errores de espacios. La prueba
manual pendiente requiere Q-15/Q-16 y un intento de prueba autorizado: finalizar una vez,
observar valores oficiales, regresar y comprobar el estado fresco del detalle. La validación
visual, TalkBack/VoiceOver, navegación real y persistencia tras reinicio no están verificadas.

## Criterios de aceptación

| Criterio                                            | Estado y evidencia                                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El resultado coincide con el backend.               | Se conserva el contrato publicado y la información recibida; probado con mocks. Pendiente contraste con una finalización real autenticada.                       |
| Cuatro o cinco aciertos representan aprobación.     | Regla publicada verificada; casos 4/5 y 5/5 aprobados y 0/5 a 3/5 reprobados pasan. Las contradicciones oficiales se advierten sin alterar el booleano.          |
| El estado de la lección se actualiza correctamente. | GET fresco y callback implementados y probados. Pendiente aplicación y visualización en Q-15/Q-16.                                                               |
| No se finaliza varias veces desde la interfaz.      | Bloqueo inmediato, petición compartida y cierre conocido probados. Requiere conservar el controlador por intento; política backend entre sesiones no verificada. |

El avance modular está preparado para revisión e integración técnica, con las dependencias
anteriores explícitas. **Q-17 no está terminada de extremo a extremo** y la batería global
no está verde por los fallos de base documentados. No se hizo push, PR ni merge.

Registro de IA y revisión humana pendiente: [Q-17-registro-ia.md](Q-17-registro-ia.md).
