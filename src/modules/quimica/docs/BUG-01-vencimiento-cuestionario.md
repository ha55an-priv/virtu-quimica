# BUG-01 — Vencimiento del cuestionario

Fecha: 2026-12-03 (America/La_Paz). Base: `origin/development`,
`67700d96d51aa8326940296c9af3331dd5787d37`.
Rama: `fix/bug-01-vencimiento-cuestionario`.

**Estado: implementación lista para revisión de código; validación manual en Expo Go y
validación autenticada del comportamiento del backend pendientes. No cerrar el defecto todavía.**

## Defecto y causa raíz

Al agotar los 300 segundos el estudiante seguía en la pregunta actual:

1. `validarIntentoSecuencial` descartaba `tiempoLimiteSegundos` del inicio.
2. Q-16 carecía de referencia temporal, comprobaciones de plazo y transición por vencimiento.
3. `crearCuestionarioConResultados` solo entregaba Q-17 con fase `completado` y cinco
   confirmaciones. Un intento incompleto nunca podía llegar al cierre.
4. La pantalla carecía de aviso, recuperación y salida en ese estado.

La caracterización existente reproducía el defecto adelantando el reloj a 301 segundos:
seguía en `pregunta`, con resultado `null`. Ahora esa prueba exige `vencido` exactamente
a los 300 segundos y acceso explícito a recuperación, sin ejecutar un POST al vencer.

## Inicio y conservación del intento

`LeccionDetalleScreen.iniciar` solicita una sola vez `POST /cuestionarios/{id}/iniciar`
mediante el servicio Q-15. El padre guarda `{ fase: 'activo', flujo }` en su estado React.
Q-16 conserva la instancia Q-17 por intento; las pantallas solo se suscriben a ellas.

Se captura `referenciaLocalMs` inmediatamente antes del POST de inicio y se transmite
junto al ID de cuestionario. Esa referencia incluye conservadoramente la latencia inicial.
No se modifica el envelope del servidor ni se presenta esa referencia como una fecha oficial.
Rerenderizar, desuscribirse o remontar la pantalla con el mismo flujo no reinicia el plazo.

## Contrato público verificado

Consulta GET real del [Swagger](https://backend-virtu.onrender.com/docs/) y de
[su especificación incrustada](https://backend-virtu.onrender.com/docs/swagger-ui-init.js):
HTTP 200, OpenAPI 3.0.3, API 1.2.0, el 2026-12-03. `/openapi.json` devuelve 404.
Todas las rutas siguientes son relativas a `/api` y requieren BearerAuth.
Se reutiliza el cliente Axios autenticado del proyecto; no se agregan credenciales.

| Operación                                 | Confirmado en la documentación                                                                                                              | Límite de la evidencia                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `POST /cuestionarios/{id}/iniciar`        | 201; entrega `intentoId`, `numeroIntento`, `tiempoLimiteSegundos` (ejemplo: 300), `totalPreguntas`, lección y preguntas.                    | No documenta fecha de inicio ni vencimiento oficiales.                                                                |
| `POST /intentos/{id}/responder`           | 200 con confirmación y retroalimentación; 400 por pregunta ya confirmada o parámetros inválidos.                                            | No especifica el código ni el cuerpo del rechazo por tiempo agotado. No se interpreta cualquier 400 como vencimiento. |
| `POST /intentos/{id}/finalizar`           | La descripción permite cerrar tras la quinta respuesta **o al agotarse el tiempo**. 200 con resultado oficial, sin requestBody documentado. | No documenta errores, finalización duplicada ni idempotencia. No se probó un segundo POST real.                       |
| Consulta individual del estado de intento | No existe una ruta GET de estado individual en los paths publicados.                                                                        | No se inventa una ruta ni se infiere un estado remoto desde el reloj local.                                           |
| `GET /cuestionarios/{id}/historial`       | 200 con array: `id`, `numeroIntento`, `aciertos`, `calificacion`, `aprobado`, `esNotaVigente`, `fechaEjecucion`.                            | Ofrece resumen oficial, sin retroalimentación completa, total de preguntas ni estado de intento en curso.             |
| `GET /lecciones/{id}`                     | Progreso oficial `estadoEstudiante`, reutilizado por Q-17 antes del regreso normal.                                                         | No representa el estado de un intento específico.                                                                     |

`fechaEjecucion` pertenece al resultado/historial; no se usa como fecha de inicio.
La recuperación busca exactamente el `id` del intento, aunque otro tenga `esNotaVigente`.
El denominador procede del `totalPreguntas` ya validado del inicio. No se calcula nota ni
aprobación. Si faltan aciertos, calificación o aprobación, no se presenta un resultado.
Un historial vacío no demuestra que el intento esté activo, vencido o finalizado.

Esta verificación corresponde al **contrato publicado**, no a respuestas autenticadas
de una evaluación real. Quedan pendientes las reglas reales de rechazo tardío y cierre duplicado.

## Corrección

- `tiempoIntento.js` conserva una referencia local inmutable y el límite positivo y finito
  del backend. Si falta o es inválido, usa 300 segundos por el requisito y registra
  `origen: 'requisito-300s'`; no se atribuye ese valor al servidor.
- Se compara el reloj actual con el vencimiento, en lugar de restar ticks. La pantalla
  comprueba cada segundo y al recibir `AppState: active`; desmontarla elimina temporizador
  y listener. No se agregó contador visible.
- Seleccionar, enviar, la microtarea anterior al POST, confirmar y avanzar comprueban
  el plazo. La selección y el envío quedan bloqueados desde el límite exacto, incluso
  con un handler visual obtenido antes del vencimiento.
- Un envío ya iniciado conserva su promesa. Su confirmación válida puede registrarse,
  pero no abandona `vencido`, cambia de pregunta ni habilita nuevas respuestas. Un fallo
  no se interpreta como ausencia de efectos remotos. Una respuesta inválida tampoco
  desbloquea el flujo. Si el plazo vence antes de iniciar el transporte, se omite el POST.
- La recuperación Q-17 se habilita tras resolver el envío pendiente. Mientras espera,
  la salida sigue disponible. Entrar en recuperación no finaliza automáticamente.
- Q-17 permite consultar el historial o finalizar **por acción explícita**, como máximo
  una vez por instancia. Una finalización incierta bloquea otro POST; solo los GET de
  recuperación pueden repetirse. Las consultas concurrentes comparten promesa y bloquean
  el cierre/regreso mientras están pendientes.
- Si el historial devuelve el resultado oficial, se usa el presentador existente de Q-17
  y se impide finalizar de nuevo. Si no hay resultado o falla la red, se explica la
  situación sin nota ficticia y se conserva la salida.
- `onSalir` vuelve al detalle, libera el control local de inicio y solicita una lectura
  fresca de la lección; no marca progreso ni finaliza, responde o reinicia otro intento.
  El detalle conserva su regreso y su reintento de lectura si no hay red.

El bloqueo local mejora la interfaz; la autoridad y validación de respuestas pertenecen
al backend. Los estados `completado`, `recuperacion` y los resultados ya obtenidos no
retroceden por un tick tardío.

## Archivos

Nuevos:

- `services/tiempoIntento.js`.
- `__tests__/vencimientoCuestionario.test.mjs`.
- `docs/BUG-01-vencimiento-cuestionario.md`.

Modificados:

- `services/secuenciaCuestionario.js`.
- `services/flujoCuestionarioSecuencial.js`.
- `services/cuestionarioConResultados.js`.
- `services/resultadosCuestionarioService.js`.
- `services/flujoResultadosCuestionario.js`.
- `screens/CuestionarioSecuencialScreen.jsx`.
- `screens/ResultadosCuestionarioScreen.jsx`.
- `screens/LeccionDetalleScreen.jsx`.
- `__tests__/cuestionarioSecuencial.test.mjs`.
- `tests/CuestionarioSecuencialScreen.test.cjs`.
- `tests/LeccionDetalleScreen.test.cjs`.

## Pruebas y resultados

Node v24.20.0; reloj inyectable, temporizadores simulados, transporte simulado y JSX real
transformado por el harness existente. No se espera realmente cinco minutos en terminal.
Las simulaciones de primitivas React Native no acreditan comportamiento en dispositivo.

```powershell
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test src/modules/quimica/__tests__/vencimientoCuestionario.test.mjs src/modules/quimica/__tests__/cuestionarioSecuencial.test.mjs src/modules/quimica/__tests__/resultadosCuestionario.test.mjs src/modules/quimica/__tests__/cuestionariosService.test.mjs src/modules/quimica/tests/CuestionarioSecuencialScreen.test.cjs src/modules/quimica/tests/ResultadosCuestionarioScreen.test.cjs src/modules/quimica/tests/LeccionDetalleScreen.test.cjs
```

| Comprobación                                                     | Resultado                                                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Base, suites específicas Q-16/Q-17/servicios/pantallas           | 98 aprobadas, 0 fallidas; incluían una caracterización que confirmaba el defecto.                                              |
| BUG-01 + Q-16 + Q-17 + servicios y pantallas integradas          | **134 aprobadas, 0 fallidas**.                                                                                                 |
| Toda la regresión de Química en esta rama                        | 230 pruebas: 225 aprobadas y 5 fallidas del catálogo ajeno al cambio.                                                          |
| Mismas suites de Química en copia limpia de `origin/development` | 194 pruebas: 189 aprobadas y **las mismas 5 fallidas**.                                                                        |
| ESLint en los archivos JS/JSX/CJS/MJS modificados                | Aprobado.                                                                                                                      |
| Prettier en archivos modificados y documento                     | Aprobado.                                                                                                                      |
| `tsc --noEmit` desde la raíz                                     | Falla con 54 diagnósticos en `mobile/`; salida idéntica en copia limpia de la base. Faltan módulos y resolución de alias `@/`. |
| `git diff origin/development...HEAD --check`                     | Sin errores.                                                                                                                   |
| Revisión de cambios y búsqueda de credenciales en las adiciones  | Sin credenciales detectadas ni archivos ajenos incluidos.                                                                      |

La copia limpia de la base se extrajo con `git archive` en un directorio temporal;
se reutilizaron las mismas dependencias instaladas. No se corrigieron ni ocultaron los
fallos ajenos. Los cinco corresponden a:

- `catalogoElementos.test.mjs`: catálogo esperado de 10 elementos y campos de referencia.
- `integracionCatalogo.test.mjs`: alcance que no debería afirmar 118 elementos.
- `verificacionRfQ09.test.mjs`: opcionales de He/Be/F y `metadata.completo === false`.

La cobertura de BUG-01 incluye plazo vigente, límite exacto de 300s, límite distinto,
tiempos ausentes/inválidos, referencia previa al inicio, bloqueo de selección/envío/avance,
callbacks obsoletos, envío en curso con éxito/error/contrato inválido, doble pulsación,
retorno de segundo plano sin ticks, limpieza de recursos, historial oficial del mismo
intento, historial sin resultados, error de red/reconsulta, cierre incierto, intento ya
finalizado, protección de transiciones y salida compatible con BUG-02.

## Integración y commits

Q-16 mantiene las cinco preguntas secuenciales; Q-17 conserva el cierre único y el regreso
con progreso fresco. Se reutilizan su servicio, validador y presentador de resultados.

[PR #29 / BUG-02](https://github.com/ha55an-priv/virtu-quimica/pull/29): observado abierto,
sin fusionar; head `40f40e0e67eae529ce578501369a69a74d8ad099`. No se incorporó su rama.
Se mantuvieron sus nombres `onSalir`, `salirDelCuestionario` y «Salir del cuestionario»
porque la salida de un intento vencido también debe funcionar con una respuesta incierta.
Hay solapamientos en las dos pantallas de cuestionario/detalle, controladores/servicio de
resultados y pruebas de pantalla. Al integrar, conservar **un solo** bloque de render de
cuestionario activo, un solo callback de salida, el efecto temporal y las pruebas de ambos
defectos. El parche observado de #29 contiene dos bloques de render activo; no se copió
ese bloque duplicado. La integración conjunta real sigue pendiente; no se ejecutó merge.
Sus cambios de extensiones de imports pueden conservarse al resolver conflictos.

Commits de implementación y pruebas:

- `6a89748` — `fix(bug-01): detectar vencimiento del cuestionario`.
- `87ea40c` — `fix(bug-01): bloquear respuestas fuera de tiempo`.
- `99b8d1d` — `fix(bug-01): recuperar estado de intento vencido`.
- `e43e35e` — `fix(bug-01): mostrar estado de tiempo agotado`.
- `2f3a7fe` — `fix(bug-01): distinguir envios omitidos de respuestas invalidas`.
- `7bff372` — `test(bug-01): agregar regresion de vencimiento`.

Se verificó estado limpio antes de empezar, se ejecutó fetch, cambio a `development`,
pull con `--ff-only` y creación de la rama solicitada. Windows dejó ocho archivos intactos
de Q-32 al cambiar de rama; se verificó su identidad con los blobs de la rama original y
se preservaron fuera del repositorio en `../respaldo-cambio-rama-bug01/`. No forman parte
de estos commits. `produccion` no se modificó. No se hizo push, PR ni merge.

## Validación manual en Expo Go — pendiente

Desde la raíz del repositorio (no desde `mobile/`), con dependencias instaladas:

```powershell
npm start
```

Usar Expo Go compatible con el SDK 58 de la aplicación raíz y una cuenta de QA autorizada.
Registrar dispositivo, SO, versión de Expo Go, commit, ID del intento y límite recibido.
No incluir contraseñas ni tokens en capturas o trazas.

1. Abrir Química, una lección con cuestionario e iniciar. Confirmar el límite real recibido.
   Responder antes de vencer y comprobar selección, confirmación y avance normales.
2. Iniciar otro intento, dejar una pregunta pendiente y esperar el límite real (300s si
   eso entrega el backend). Comprobar aviso, alternativas bloqueadas, ausencia de envío
   y avance, y botones «Ver estado o resultados» y «Salir del cuestionario».
3. Repetir pasando a segundo plano antes del límite y regresando después. Debe bloquearse
   al volver, sin regalar otros 300 segundos. Repetir con rerenderizados del detalle.
4. Entrar a recuperación. «Consultar resultado oficial» debe hacer solo GET al historial.
   Si no hay registro calificado, debe indicar que no confirma el estado remoto.
5. Si corresponde cerrar el intento nuevo, pulsar «Finalizar cuestionario» dos veces
   rápidamente. Verificar un único POST, nota oficial y regreso con GET de lección.
6. Con una herramienta de red de QA, retrasar una respuesta para que cruce el vencimiento.
   Mientras espera debe seguir disponible la salida y no habilitarse otro envío ni cierre
   concurrente. Al resolverse, debe permanecer vencido y habilitar recuperación.
7. Cortar la conexión durante el envío y comprobar la salida de BUG-02, sin reenvío. Cortarla
   durante un cierre y verificar que nunca reaparece un botón capaz de repetir el POST.
   Restaurar la conexión y consultar el historial para recuperar el mismo intento.
8. Cortar la red en recuperación y salir: el detalle debe permitir volver/reintentar su
   lectura, sin inventar progreso. Confirmar accesibilidad y áreas táctiles en dispositivo.
9. Completar cinco respuestas dentro del plazo y comprobar todo el recorrido Q-16/Q-17.
   Comprobar el resumen de un intento ya calificado, aunque exista otra nota vigente.

## Limitaciones, evidencias e IA

- Pendientes: capturas/video de los casos anteriores, trazas HTTP saneadas de QA, revisión
  visual/accesible en Expo Go y firma de revisión humana. Ninguna se declara realizada.
- No se crean intentos reales ni se cambia progreso remoto durante las pruebas automatizadas.
  El rechazo tardío y el cierre duplicado del backend necesitan validación autenticada.
- El reloj es local, puede divergir del servidor o alterarse en el dispositivo; la referencia
  previa al POST puede bloquear ligeramente antes. No es una garantía de plazo oficial.
- El fallback de 300s es una protección del requisito, no un límite oficial de futuros
  cuestionarios. El backend sigue validando cada operación.
- Se conserva el estado durante la vida de la instancia; no se implementa persistencia
  tras terminar el proceso, recargar JavaScript o abrir la cuenta en otro dispositivo.
- El historial no acredita estado remoto ni proporciona retroalimentación completa. Si el
  servidor nunca publica el resultado, solo se ofrece consulta posterior o salida segura.
- El JSX se ejercita con mocks de React/React Native; no reemplaza una prueba de montaje
  real, segundo plano nativo o lector de pantalla.
- Se utilizó IA (Codex) para investigación, implementación, pruebas y este informe. Se
  realizó revisión automatizada de transiciones, concurrencia y diff por IA. La revisión
  humana del código, del contrato en un intento real y de las evidencias queda pendiente.
