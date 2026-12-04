# Sprint 2 — Registro de interacción con IA: Q-16

- Fecha: 2026-12-01, America/La_Paz.
- Herramienta: Codex, sobre el repositorio local de Virtu Química.
- Base dependiente: rama Q-17, commit `4cb342f544138fc70a6b09f622b53704527950bf`.

## Prompt del usuario

Pedido recibido como adjunto: «VIRTU QUÍMICA — SPRINT 2 — Q-16». Se solicitó implementar
la pantalla secuencial, revisar Q-15/Q-17 y Swagger, proteger respuestas y finalización,
separar commits, ejecutar pruebas del código real y documentar límites. Extractos textuales:

> Debes evitar duplicar código de Q-15 o Q-17.

> No supongas que un intento contiene cinco preguntas si el backend informa otra estructura. Detecta y reporta cualquier diferencia con el requisito de Trello.

> Manejar resultados inciertos sin reenviar automáticamente una respuesta que el servidor pudo haber recibido.

> No declares que la pantalla funciona de extremo a extremo si Q-15 aún no está integrada.

> No hacer push, PR ni merge todavía.

No hubo prompts posteriores de corrección ni aprobación humana durante esta implementación.

## Código generado y decisiones

- Validación de intento, orden recibido y transiciones puras en `secuenciaCuestionario.js`.
- Controlador observable con servicio Q-15 inyectable y promesas únicas por pregunta en
  `flujoCuestionarioSecuencial.js`.
- Pantalla React Native y componente de feedback con estilos existentes, sin navegar mediante
  parámetros que contengan funciones.
- Adaptador `cuestionarioConResultados.js`, que conserva el controlador y usa la pantalla
  reales de Q-17. No se copió ni modificó su implementación.
- Fixtures aislados, pruebas de lógica y JSX real, documentación técnica y este registro.

## Problemas encontrados y validaciones

1. Q-17 tiene el PR #17 abierto: se creó la rama desde su referencia remota, sin merge ni
   cherry-pick. El futuro PR Q-16 debe dirigirse temporalmente a Q-17.
2. Q-15 no se encontró disponible. Se definió una interfaz de intento ya iniciado y transporte
   inyectable, sin reimplementar su inicio ni modificar lecciones o navegación global.
3. Swagger entrega las preguntas en el inicio; su ejemplo muestra solo una aunque la regla
   exija cinco. Se rechazan colecciones incompletas, sin inventar preguntas.
4. Un HTTP 400 puede indicar respuesta ya confirmada o parámetros inválidos. La falta de una
   consulta de recuperación verificada impide reconstruir ese estado: se bloquea el reenvío
   y se documenta la reconciliación pendiente con Q-15/backend.
5. Se corrigió el formato de los archivos nuevos con Prettier antes de confirmarlos. Para
   resumir el lint global se utilizó el JSON con Node; el resumen inicial de PowerShell
   falló al enumerar el arreglo, sin afectar el resultado guardado de ESLint.
6. Se comprobaron 40 pruebas Q-16 y 45 regresiones Q-17, todas aprobadas. La batería general
   mantiene exactamente cinco fallos del catálogo presentes en la base. El lint conserva
   sus 5313 errores previos, sin nuevos diagnósticos. No se ocultaron ni corrigieron fallos ajenos.

## Revisión humana pendiente

El código fue revisado y probado por el agente con mocks. La inspección real del backend se
limitó a un GET público de Swagger; no se usaron credenciales ni se realizaron evaluaciones
de estudiantes. No hubo pruebas visuales en Expo, Android/iOS ni aprobación humana aún.

Quedan por revisar con el equipo: contrato de Q-15, preservación del controlador por intento,
recuperación tras errores, gestión del tiempo, apertura desde la navegación y aplicación del
progreso al regresar. La validación humana debe contrastar el recorrido real con un intento
autorizado. No se registra aprobación ficticia ni se declara completa la integración visual.

Detalle de contratos y comandos: [Q-16-cuestionario-secuencial.md](Q-16-cuestionario-secuencial.md).
