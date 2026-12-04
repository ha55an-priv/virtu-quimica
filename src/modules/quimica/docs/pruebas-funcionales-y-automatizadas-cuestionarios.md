# Pruebas funcionales y automatizadas de cuestionarios de Química

## Validación de integración en Expo Go

Estos resultados manuales se consignan a partir del reporte del equipo. En esta revisión no
se repitieron pruebas en dispositivo ni se escribieron datos en el backend.

| Caso manual                         | Resultado reportado y alcance                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Temporizador                        | Funcionamiento reportado. La pantalla muestra el tiempo restante del intento.                                                                                                        |
| Vencimiento                         | Funcionamiento reportado. Al agotarse el tiempo, se bloquea el cuestionario.                                                                                                         |
| Recuperación del resultado oficial  | Funcionamiento reportado. El flujo permite recuperar el resultado oficial del intento.                                                                                               |
| Recuperación de unidades y progreso | Funcionamiento reportado. BUG-04 conserva además la confirmación de que la unidad pasó a estudiada en Expo Go.                                                                       |
| Aprobación y reprobación            | La evidencia histórica de esta página registra 4/5 aprobado y 3/5 reprobado.                                                                                                         |
| Consultas del panel docente         | Funcionamiento reportado. El reporte no detalla cuentas, IDs, respuestas ni variantes de error.                                                                                      |
| Modo avión antes de iniciar         | Defecto reproducido en Expo Go por el usuario. Tras reconectar, el botón seguía bloqueado y reabrir habilitaba el inicio. Queda por repetir en dispositivo con la corrección actual. |

### Regresiones automatizadas del inicio

La pantalla hace una lectura autenticada de `GET /lecciones/:id` antes de intentar el
`POST /cuestionarios/{id}/iniciar`. Si falla esa lectura, el POST no se ejecutó y el
estudiante puede volver a presionar **Iniciar cuestionario**. La referencia del temporizador se
captura inmediatamente antes del POST, una vez terminada la lectura. Las pruebas simulan
también un error de red después de invocar el POST y comprueban que no se reenvía. Reabrir la
lección conserva el bloqueo en curso o incierto para la misma sesión en memoria.

### Limitación pendiente del contrato

La lectura previa comprueba que pudo hacerse una consulta, pero un corte posterior puede
dejar el inicio incierto. El [Swagger publicado](https://backend-virtu.onrender.com/docs/)
no documenta una consulta de intento activo ni una clave de idempotencia para iniciar. El
historial de resultados no permite determinar si existe un intento aún en curso. La aplicación
mantiene la protección en memoria durante la sesión actual. Un reinicio de la app o una nueva
sesión no conserva ese estado ni demuestra qué procesó el servidor. La reconciliación de un
inicio incierto requiere soporte del backend.

## Resultados históricos y procedencia

Las pruebas automatizadas ejecutan servicios y controladores reales con transporte simulado.
Las pruebas de pantalla renderizan el JSX con primitivas nativas aisladas. Ninguna de ellas
realiza solicitudes al backend ni verifica el comportamiento en un dispositivo.

| Ejecución                             | Total | Aprobadas | Fallidas |
| ------------------------------------- | ----: | --------: | -------: |
| Suite completa antes de los cambios   |   187 |       182 |        5 |
| Suite completa después de los cambios |   190 |       185 |        5 |

La suite focalizada de cuestionarios, lecciones y progreso pasó las **115 de 115** pruebas.

Los cinco fallos coinciden antes y después. Dos pertenecen a `catalogoElementos.test.mjs`
(cantidad y tabla de referencia), uno a `integracionCatalogo.test.mjs` (alcance de la fuente)
y dos a `verificacionRfQ09.test.mjs` (ejemplos opcionales y alcance). Son pruebas del catálogo
con expectativas anteriores a los datos actuales.

Los resultados de Expo Go de la tabla siguiente fueron reportados por el equipo. Corresponden
a datos reales de la unidad **60001** y no se repitieron durante esta revisión. Cada cuestionario
tiene cinco preguntas, cuatro opciones por pregunta y un límite configurado de 300 segundos.

| Lección y cuestionario | Aciertos | Calificación oficial | Resultado | Progreso tras finalizar |
| ---------------------- | -------: | -------------------: | --------- | ----------------------- |
| 90001                  |      4/5 |                  5.8 | Aprobado  | ESTUDIADO               |
| 90002                  |      3/5 |                  4.6 | Reprobado | PENDIENTE               |

## Matriz de casos

Las referencias de la columna automatizada corresponden a archivos terminados en
`.test.mjs` o `.test.cjs`. «Caracterizado» indica que la prueba confirma el comportamiento
observado de un defecto abierto.

| Caso                              | Resultado esperado                                                                             | Evidencia automatizada con simulación                                                                                                               | Evidencia en Expo Go                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1. Inicio                         | Un POST de inicio abre un intento válido para la lección.                                      | Pasa. `cuestionariosService` y `LeccionDetalleScreen`.                                                                                              | Consta en ambos recorridos reportados.                                                                      |
| 2. Secuencia                      | Se presentan cinco preguntas en orden, una a la vez.                                           | Pasa. `cuestionarioSecuencial` y prueba de recorrido ampliada en `CuestionarioSecuencialScreen`.                                                    | Se completaron ambos cuestionarios. Falta registrar la comprobación por paso.                               |
| 3. Opciones                       | Cada pregunta muestra cuatro opciones.                                                         | Pasa. La prueba ampliada cuenta cuatro radios en cada paso.                                                                                         | Falta registrar el conteo por paso.                                                                         |
| 4. Selección y confirmación       | Se envía la opción elegida y se muestra la retroalimentación recibida.                         | Pasa. `cuestionarioSecuencial`, `cuestionariosService` y `CuestionarioSecuencialScreen`.                                                            | Ambos recorridos registraron respuestas. Falta registrar la retroalimentación por pregunta.                 |
| 5. Inmutabilidad                  | Una respuesta confirmada permanece bloqueada.                                                  | Pasa. `cuestionarioSecuencial` y `CuestionarioSecuencialScreen`.                                                                                    | Pendiente de intento de cambio en la interfaz.                                                              |
| 6. Pulsaciones repetidas          | Un solo POST por inicio, pregunta y cierre. Dos pulsaciones de Siguiente avanzan una sola vez. | Pasa. `LeccionDetalleScreen`, `cuestionariosService` y pruebas de ambas pantallas.                                                                  | Pendiente con registro de solicitudes.                                                                      |
| 7. Identidad del intento          | Las cinco respuestas y el cierre conservan el ID devuelto al iniciar.                          | Pasa. `cuestionariosService` comprueba las rutas exactas.                                                                                           | Pendiente de cotejar IDs en una traza autorizada.                                                           |
| 8. Pérdida de conexión            | Se informa el fallo y se evitan reenvíos y resultados ficticios.                               | Pasa. Nueva prueba de inicio en `LeccionDetalleScreen` y cobertura existente de respuesta y cierre. La recuperación queda abierta.                  | Pendiente en inicio, respuesta y cierre.                                                                    |
| 9. Errores y respuestas inválidas | Se rechazan contratos incorrectos y un 400 de respuesta deja la confirmación incierta.         | Pasa. `cuestionariosService`, `cuestionarioSecuencial` y `resultadosCuestionario`. Los códigos adicionales se prueban como simulaciones defensivas. | El 400 por respuesta ya registrada queda cubierto en simulación. Su prueba directa requeriría autorización. |
| 10. Vencimiento                   | Al cumplirse el límite debe existir un camino para cerrar el intento.                          | **Defecto caracterizado.** Con reloj simulado a 301 s, el flujo sigue en pregunta y no habilita resultados.                                         | Pendiente de corroboración y de verificar la respuesta real del servidor.                                   |
| 11. Finalización                  | Tras cinco confirmaciones se solicita el cierre una sola vez.                                  | Pasa. `cuestionariosService`, `CuestionarioSecuencialScreen` y `ResultadosCuestionarioScreen`.                                                      | Confirmada en ambos recorridos reportados.                                                                  |
| 12. Resultados                    | La nota y el detalle se muestran tal como los devuelve la API.                                 | Pasa. `resultadosCuestionario` y `ResultadosCuestionarioScreen`.                                                                                    | Notas 5.8 y 4.6 confirmadas por el equipo. Cotejo del detalle por pregunta pendiente.                       |
| 13. Aprobación                    | Con 4/5 o 5/5 se presenta la aprobación oficial.                                               | Pasa para ambos valores. `resultadosCuestionario` y `ResultadosCuestionarioScreen`.                                                                 | 4/5 confirmado. 5/5 pendiente.                                                                              |
| 14. Reprobación                   | Con 0/5 a 3/5 se presenta la reprobación oficial.                                              | Pasa para los cuatro valores. `resultadosCuestionario` y `ResultadosCuestionarioScreen`.                                                            | 3/5 confirmado. 0/5, 1/5 y 2/5 pendientes si se requiere validación exhaustiva en servidor.                 |
| 15. Progreso                      | Al volver, el detalle y el listado aplican el estado de lección de un GET fresco.              | Pasa. `resultadosCuestionario`, `LeccionDetalleScreen` y `UnidadesLeccionesScreen`. El estado agregado de la unidad puede quedar desactualizado.    | ESTUDIADO y PENDIENTE reportados para las lecciones. Estado agregado pendiente.                             |
| 16. Nuevo intento                 | Volver de una evaluación reprobada permite iniciar otro intento y usar el nuevo identificador. | Pasa. Nueva prueba de `LeccionDetalleScreen`, con respuesta fresca PENDIENTE y un ID distinto.                                                      | Pendiente de verificar historial y nota vigente.                                                            |

## Defectos y limitaciones sin corregir

| ID y gravedad | Archivo                                                                                                                  | Esperado                                                                                                            | Observado y reproducción                                                                                                                                                                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 · Alta   | `services/secuenciaCuestionario.js`, `services/cuestionarioConResultados.js`, `screens/CuestionarioSecuencialScreen.jsx` | Consumir el límite recibido y permitir el cierre por vencimiento que describe el contrato.                          | El modelo de intento no conserva el tiempo; resultados exige cinco confirmaciones y la vista carece de transición por vencimiento. Iniciar con `tiempoLimiteSegundos: 300` y avanzar el reloj a 301 s antes de confirmar las cinco. La prueba de caracterización observa fase `pregunta` y ausencia de flujo de resultados.                                       |
| D-02 · Media  | `screens/LeccionDetalleScreen.jsx`                                                                                       | Tras un fallo al iniciar, ofrecer una vía segura de recuperación o explicar qué hacer según el estado del intento.  | El bloqueo de inicio permanece activo después de cualquier fallo en ese detalle. Simular `ERR_NETWORK` en el POST, restaurar la conexión y permanecer en el detalle. El botón sigue deshabilitado. La prueba confirma que pulsar de nuevo no escribe. Reabrir la lección habilita otro inicio, pero no comprueba si el servidor registró el anterior.             |
| D-03 · Alta   | `services/flujoCuestionarioSecuencial.js`, `screens/CuestionarioSecuencialScreen.jsx`                                    | Poder salir del estado incierto de forma explícita o recuperar el intento si el backend ofrece un mecanismo seguro. | Al fallar una confirmación, la vista bloquea selección, envío y avance. El cuestionario carece de una acción propia de salida o recuperación en ese estado. Simular una pérdida de red al enviar y restaurarla. Bloquear el reenvío es correcto; el defecto es la ausencia de un camino posterior dentro del flujo.                                               |
| D-04 · Media  | `screens/UnidadesLeccionesScreen.jsx`, `services/progresoLeccion.js`                                                     | Si el servidor cambia el progreso agregado de la unidad, la lista debe reflejarlo a partir de una consulta fresca.  | El regreso refresca la lección y actualiza su fila; la etiqueta de unidad conserva el árbol cargado. Completar la última lección pendiente de una unidad y volver al listado sin desmontarlo. El cambio de la unidad en el servidor es una precondición por verificar en Expo Go. La prueba existente del actualizador confirma que este conserva `estadoUnidad`. |

Si se pierde la respuesta del cierre, el flujo de resultados evita repetir el POST y permite
volver consultando la lección. Ese GET verifica el progreso, pero no recupera la nota ni el
detalle completo del intento perdido. La documentación disponible no define cómo reanudar un
intento incierto ni cómo recuperar su retroalimentación completa. Tampoco se confirmó qué código
devuelve la API al responder después del vencimiento.

## Pruebas manuales pendientes en Expo Go

Realizar estos casos solo tras autorizar nuevos intentos. Usar una cuenta de QA adecuada,
puesto que al finalizar otra evaluación el servidor puede cambiar la nota vigente.

1. Abrir una de las lecciones de la unidad 60001. En cada paso, comprobar cuatro opciones,
   selección única, feedback y bloqueo de cambios tras confirmar. Pulsar repetidamente iniciar,
   enviar, siguiente y finalizar. Si se dispone de traza autorizada, cotejar un POST por
   operación y el mismo ID de intento en respuestas y cierre.
2. En intentos separados, interrumpir la conexión al iniciar, responder y finalizar.
   Restaurarla y verificar los mensajes y el estado visible. Registrar si el servidor alcanzó
   a persistir la operación antes de repetirla. Para el cierre, verificar también el regreso
   mediante la consulta de la lección.
3. Iniciar y dejar una pregunta pendiente más de 300 segundos. Registrar si aparece un aviso
   o una forma de cerrar, y la respuesta del servidor si se prueba un envío posterior al plazo.
4. Completar un intento con 5/5 y cotejar la nota, el estado y el detalle por pregunta.
   Cubrir 0/5, 1/5 y 2/5 si se requiere comprobar cada resultado también contra el backend.
5. Después de reprobar, volver a la lección y realizar otro intento. Confirmar un nuevo ID,
   historial y nota vigente. Con una cuenta de QA que pueda completar la última lección
   pendiente de la unidad, comparar la etiqueta de unidad antes y después de recargar el árbol.

## Reproducción automatizada en PowerShell

```powershell
$pruebas = rg --files src -g '*.test.cjs' -g '*.test.mjs' -g '*.test.js'
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test $pruebas
```
