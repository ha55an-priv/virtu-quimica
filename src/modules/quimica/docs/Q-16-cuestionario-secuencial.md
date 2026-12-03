# Q-16 — Cuestionario secuencial

## Integración actual con el servicio

Desde una sesión de estudiante, abrir **Lecciones**, seleccionar una lección de Química con
cuestionario y pulsar **Iniciar cuestionario**. Esta acción usa el identificador del
cuestionario del detalle. El servicio valida el intento recibido y su correspondencia con
la lección antes de abrir la secuencia.

El controlador conserva el `intentoId` devuelto por el servidor para cada respuesta y la
finalización. Tras la quinta respuesta, pulsar **Ver resultados** y **Finalizar cuestionario**.
Comprobar la nota oficial, los aciertos, la aprobación y la retroalimentación. **Volver a la
lección** consulta `GET /lecciones/:id` y aplica el estado oficial al detalle y al listado.

Para una prueba manual en Expo Go, ejecutar `npm.cmd start` en Windows, escanear el QR e
iniciar sesión en un entorno autorizado para evaluaciones. El inicio crea un intento real y
la finalización puede actualizar la nota vigente. Una doble pulsación durante el inicio, un
envío o el cierre debe producir una sola solicitud. La prueba automatizada usa un transporte
aislado y no crea intentos reales.

El contrato se contrastó nuevamente con el [Swagger de Virtu](https://backend-virtu.onrender.com/docs/).
La aplicación conserva la finalización explícita tras cinco confirmaciones. Swagger también describe
el cierre por vencimiento, pero queda pendiente verificar el comportamiento real al expirar, la
recuperación de intentos interrumpidos y el reenvío seguro tras una respuesta perdida. Ante un inicio
incierto, se bloquea otro POST mientras permanezca abierto el detalle. La integración conserva el
intento en memoria mientras está abierta la pantalla y deja la autorización y las reglas de
progreso al servidor.

## Rama y alcance

Las secciones siguientes registran el alcance original de Q-16, previo a la integración anterior.

Rama: `feature/q-16-cuestionario-secuencial`, creada desde
`origin/feature/q-17-resultados-cuestionario`, commit `4cb342f544138fc70a6b09f622b53704527950bf`.
El [PR #17](https://github.com/ha55an-priv/virtu-quimica/pull/17) se verificó abierto y sin
fusionar hacia `development` al comenzar esta tarea, el 2026-12-01.

El futuro PR de Q-16 debe apuntar **temporalmente a `feature/q-17-resultados-cuestionario`**.
Cuando Q-17 se integre, cambiar el destino a `development` y revisar de nuevo el diff y las
regresiones. No se hizo merge ni cherry-pick de Q-17. Q-16 no tiene upstream configurado para
evitar publicar accidentalmente sobre su dependencia. No se hizo push, PR ni merge.

Q-15 no se encontró en la base, las ramas remotas actualizadas ni una búsqueda por código en
títulos de PR. Q-16 recibe un intento ya iniciado y un transporte inyectable. No duplica el
inicio, la autenticación ni el servicio que corresponde a ese compañero.

**Se implementan la secuencia, pantalla y conexión interna con Q-17; no están conectadas a la
navegación habitual.** No se modifican rutas, lecciones, código de Q-17 ni componentes de otros
compañeros. El detalle existente de Q-13 no expone aún el progreso necesario para completar
visualmente el regreso; se conserva el callback y GET de Q-17 para la integración posterior.

## Contratos HTTP inspeccionados

Fuente: [Swagger](https://backend-virtu.onrender.com/docs/) y su especificación embebida en
[swagger-ui-init.js](https://backend-virtu.onrender.com/docs/swagger-ui-init.js), consultada
por GET con HTTP 200. OpenAPI `3.0.3`, versión `1.2.0`; base `/api`. Las tres rutas usan
`BearerAuth`. No se usaron credenciales, JWT ni operaciones de escritura reales.

| Operación                                             | Método y ruta                      | Cuerpo                                                        | Respuesta publicada                                                                                                                           |
| ----------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio y obtención de preguntas, responsabilidad Q-15 | `POST /cuestionarios/{id}/iniciar` | No documenta cuerpo.                                          | `201`, `{ status: 'success', data: { intentoId, numeroIntento, tiempoLimiteSegundos, totalPreguntas, leccion: { id, titulo }, preguntas } }`. |
| Confirmar respuesta, transporte suministrado por Q-15 | `POST /intentos/{id}/responder`    | `{ preguntaId, opcionSeleccionadaId }`, enteros obligatorios. | `200`, `{ status: 'success', data: { preguntaId, esCorrecta, explicacion, opcionCorrectaId, respuestasConfirmadas, totalPreguntas } }`.       |
| Resultados, servicio existente Q-17                   | `POST /intentos/{id}/finalizar`    | No documenta cuerpo.                                          | `200`, resultados oficiales, aciertos, calificación, aprobación y retroalimentación.                                                          |

No se encontró un GET separado de preguntas o del estado de una respuesta: el inicio entrega
las preguntas. Se utiliza **`intentoId`**, no `cuestionarioId`, para responder y finalizar;
`leccion.id` es el identificador para el refresco posterior de Q-17.

Cada pregunta publicada tiene `{ id, orden, enunciado, opciones: [{ id, texto }] }`. Swagger
establece cinco preguntas de opción única y cuatro alternativas por pregunta. Su ejemplo
solo ilustra una pregunta aunque declare cinco: Q-16 no toma ese ejemplo parcial como una
colección completa ni inventa las restantes. Si la respuesta real no trae cinco preguntas,
total numérico cinco y cuatro opciones válidas en cada una, se bloquea con un error de contrato.

Se conserva el orden del arreglo recibido, sin ordenar por `orden` ni por id. Los ids se
validan como enteros positivos, las preguntas no pueden duplicarse ni las opciones repetirse
dentro de una pregunta. Son validaciones defensivas del consumidor sobre la descripción y
los ejemplos; Swagger no ofrece esquemas `required` de todas las respuestas.

### Confirmación, corrección y errores

Una confirmación válida debe tener `status: 'success'`, el id de la pregunta actual,
`totalPreguntas: 5` y `respuestasConfirmadas` igual a la posición actual más uno. Si el conteo
indica otra posición, Q-16 no salta a ella ni considera enviadas preguntas localmente.

Cuando llegan `esCorrecta`, `explicacion` u `opcionCorrectaId`, se validan sus tipos y que la
opción correcta pertenezca a la pregunta. Los campos de feedback ausentes no se deducen:
puede mostrarse «Respuesta confirmada» sin afirmar correcta o incorrecta. La alternativa
seleccionada se conserva bloqueada y se muestran únicamente datos recibidos del servidor.

Swagger documenta `400` para una pregunta ya confirmada o parámetros inválidos. Ese código
por sí solo no permite reconstruir la confirmación perdida. No se intentó responder dos veces
contra el backend. Los demás errores HTTP, timeout y red están cubiertos con mocks, sin afirmar
que todos sus códigos se hayan observado en vivo para esta operación.

Cualquier fallo de transporte o confirmación inválida deja el intento en estado `incierto`:
no hay avance, modificación, confirmación ficticia ni reenvío automático o por otro clic. Q-15
y backend deben acordar cómo reconciliar ese intento antes de ofrecer recuperación. No se
crea ni se usa un endpoint ficticio de recuperación.

## Arquitectura y estados

- [secuenciaCuestionario.js](../services/secuenciaCuestionario.js): validación, copias inmutables
  con campos permitidos, pregunta actual y transiciones puras. Descarta campos de corrección
  anticipados del inicio; la vista nunca recibe una solución por esa vía.
- [flujoCuestionarioSecuencial.js](../services/flujoCuestionarioSecuencial.js): instancia observable
  por intento y envío inyectable. Cada pregunta conserva una sola promesa de envío.
- [CuestionarioSecuencialScreen.jsx](../screens/CuestionarioSecuencialScreen.jsx): una pregunta,
  cuatro radios accesibles, selección visible, conteo de confirmadas y botones protegidos.
- [RetroalimentacionRespuesta.jsx](../components/RetroalimentacionRespuesta.jsx): feedback
  después de una confirmación válida, sin calcular la corrección.
- [cuestionarioConResultados.js](../services/cuestionarioConResultados.js): conexión con los
  módulos reales de Q-17, sin otro servicio de resultados.

| Estado local | Acciones permitidas                                                                 |
| ------------ | ----------------------------------------------------------------------------------- |
| Sin flujo    | Mensaje de ausencia de intento; no hay peticiones al montar.                        |
| `pregunta`   | Seleccionar; enviar solo con una alternativa válida.                                |
| `enviando`   | Indicador de carga; no seleccionar, reenviar ni avanzar.                            |
| `confirmada` | Feedback y selección bloqueados; Siguiente o Ver resultados en la quinta.           |
| `incierto`   | Error; no reenviar, modificar, avanzar ni abrir resultados.                         |
| `error`      | Contrato inicial inválido o transporte no disponible; no se fabrican preguntas.     |
| `completado` | Tras cinco confirmaciones y Ver resultados, renderizar Q-17 si se usa el adaptador. |

No existe una acción para retroceder o elegir un índice. Un segundo clic en Siguiente no
salta la pregunta recién abierta: su respuesta todavía no está confirmada. El feedback anterior
y la selección se limpian al avanzar. La quinta confirmación permanece visible hasta pulsar
Ver resultados; no se hace un cierre automático mientras el estudiante lee la explicación.

## Contrato de integración Q-15 / Q-16 / Q-17

Q-15 debe suministrar el cuerpo original de la respuesta de inicio y
`responder(intentoId, cuerpo) => Promise<cuerpo HTTP de respuesta>`.
La siguiente equivalencia describe el transporte esperado; **no se agregó como un segundo
servicio de Q-15** en producción:

```js
async function responder(intentoId, cuerpo) {
  const { data } = await httpClient.post(`/intentos/${intentoId}/responder`, cuerpo);
  return data;
}
```

El token sigue bajo responsabilidad del `httpClient` existente. No enviar el objeto Axios
completo ni solo `payload.data` al controlador: la confirmación necesita el envelope
`{ status, data }` para validar el éxito. Solo se envían los dos ids del cuerpo, no notas ni
respuestas correctas.

```js
import { crearCuestionarioConResultados } from '../services/cuestionarioConResultados';

// Una sola vez por intento, conservada por su propietario, nunca en cada render.
const flujo = crearCuestionarioConResultados({ intento: respuestaInicioQ15, responder });
```

```jsx
import CuestionarioSecuencialScreen from './CuestionarioSecuencialScreen';

<CuestionarioSecuencialScreen
  flujo={flujo}
  onVolver={async (leccionActualizada) => {
    // Punto de conexión pendiente con Q-15: aplicar estadoEstudiante y regresar al detalle.
  }}
/>;
```

Estos fragmentos muestran la interfaz futura, no un recorrido actualmente registrado en la
aplicación. El propietario debe conservar el flujo al remontar la vista y crear otro únicamente
para un nuevo intento real. No pasar funciones ni controladores por `route.params`. Si la app
se reinicia, hace falta reconciliar el estado con backend: no hay persistencia ni garantía de
exclusión entre dispositivos implementada en Q-16.

Después de las cinco confirmaciones, `obtenerFlujoResultados()` habilita y conserva una sola
instancia de `crearFlujoResultadosCuestionario` con los ids del intento y la lección. La pantalla
cambia al componente real `ResultadosCuestionarioScreen`. Finalizar sigue siendo una acción
explícita de Q-17 y conserva su protección contra doble POST. El regreso reutiliza su GET
fresco y callback; no se marca el progreso localmente ni se modifica Q-13 para aparentarlo.

El servicio de inicio y el control del tiempo siguen pendientes de Q-15. Swagger permite
finalizar tras la quinta respuesta o al agotarse el tiempo, pero Q-16 no inventa un reloj
local ni simula su vencimiento. La vía de finalización por tiempo requiere coordinación con
Q-15/Q-17; la transición implementada aquí corresponde a las cinco preguntas confirmadas.

## Verificaciones y límites

```bash
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test src/modules/quimica/__tests__/cuestionarioSecuencial.test.mjs src/modules/quimica/tests/CuestionarioSecuencialScreen.test.cjs
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test src/modules/quimica/__tests__/resultadosCuestionario.test.mjs src/modules/quimica/tests/ResultadosCuestionarioScreen.test.cjs
git diff origin/feature/q-17-resultados-cuestionario...HEAD --check
```

- Q-16: **40 aprobadas, 0 fallidas**. Se ejecutan funciones y componentes reales con mocks de
  transporte, suscripción React y primitivas nativas. Las pruebas incluyen la pantalla real de Q-17.
- Regresiones Q-17: **45 aprobadas, 0 fallidas**.
- Módulo completo: **147 aprobadas y 5 fallidas de 152**. La base Q-17 arroja **107 aprobadas y
  los mismos 5 fallos de 112**. Se compararon los nombres de los fallos: sin diferencias.
- Los cinco fallos corresponden a expectativas antiguas del catálogo (subconjunto de diez
  elementos, opcionales y `completo=false`) frente a la fuente actual de 118. No se tocaron.
- ESLint y Prettier de archivos Q-16: correctos. Lint global: **5313 errores**, mismos
  diagnósticos que en la base, ninguno añadido. Sin cambios de dependencias o configuración.

Datos ficticios aislados: [fixtures/cuestionarioSecuencial.mjs](../__tests__/fixtures/cuestionarioSecuencial.mjs).
No se agregan al catálogo ni se presentan como respuestas reales. No se hicieron POST de
inicio, respuesta o finalización contra el backend, ni pruebas visuales en dispositivo.

Los cinco criterios de Trello están cubiertos en el módulo probado: cinco preguntas
secuenciales, cuatro opciones, un envío por pregunta, feedback posterior y bloqueo de saltos.
La validación de extremo a extremo sigue pendiente de Q-15 y la navegación real. Antes de dar
la historia por terminada, verificar en un dispositivo el inicio autorizado, envío, feedback,
paso a Q-17, cierre único y regreso al detalle con estado actualizado.

El avance está preparado para revisión y un PR dependiente hacia Q-17, con estos límites.
No equivale a declarar terminada la historia desde la navegación principal.
Registro de IA: [Q-16-registro-ia.md](Q-16-registro-ia.md).
