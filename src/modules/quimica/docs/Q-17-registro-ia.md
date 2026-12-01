# Sprint 2 — Registro de interacción con IA: Q-17

- Fecha de trabajo: 2026-12-01 (America/La_Paz).
- Herramienta: Codex, en conversación de trabajo sobre el repositorio local de Virtu Química.
- Historia: Q-17 — Mostrar resultados y aprobación del cuestionario.
- Base: `development`, `59ca5bacd960183976082e8f2eb16ec6a6f437ac`.

## Prompt utilizado

Se recibió un único pedido del usuario, adjunto como texto, titulado
«Virtu Química — Sprint 2 — Q-17». Sus instrucciones relevantes, citadas del pedido, fueron:

> Necesito completar la historia de usuario **Q-17 — Mostrar resultados y aprobación del cuestionario**.

> No inventes endpoints, propiedades, respuestas ni valores.

> No sustituyas el resultado autoritativo del backend con un cálculo local cuando exista una respuesta oficial.

> Si Q-15 o Q-16 aún no están integradas, no inventes pantallas ni reimplementes sus funcionalidades. Deja una interfaz de integración documentada y marca la conexión como pendiente.

> No hagas push ni crees PR todavía.

El pedido también exigió preparar una rama desde `development`, inspeccionar Swagger,
separar servicios/presentación/pantalla/protección/pruebas en commits útiles, cubrir errores
y concurrencia con mocks y documentar limitaciones y validación humana. No se recibieron
otros prompts de corrección o aprobación humana durante esta implementación.

## Código generado y decisiones asistidas

- `services/resultadosCuestionarioService.js`: transporte sobre el `httpClient` existente y
  lectura del estado original de lección.
- `services/resultadoCuestionario.js`: contrato defensivo y modelo de presentación oficial.
- `screens/ResultadosCuestionarioScreen.jsx`: pantalla y vista aislada, estilos del proyecto,
  carga/error/vacío, nota, aciertos, aprobación, retroalimentación y regreso.
- `services/flujoResultadosCuestionario.js`: una instancia por intento, bloqueo de doble POST
  y consulta fresca antes del callback de regreso.
- `__tests__/resultadosCuestionario.test.mjs` y `tests/ResultadosCuestionarioScreen.test.cjs`:
  pruebas con HTTP y primitivas nativas simuladas, ejecutando el código real.
- Documentación de esta historia y este registro.

No se generaron preguntas, respuestas correctas de producción, credenciales, JWT ni datos
de progreso ficticios para la aplicación. Los resultados sintéticos existen solo en pruebas
y se identifican expresamente como mocks.

## Problemas encontrados y tratamiento

1. Swagger documenta el resultado y la regla 4/5, pero no errores o repetición de finalización.
   Se conservan errores del transporte y se bloquea el reenvío automático del POST, incluso
   cuando un fallo de red impide saber si el servidor lo procesó.
2. El ejemplo oficial tiene `calificacion: 7` y `aciertos: 5`. Se muestran como métricas
   distintas; no se inventa un máximo ni una conversión local de notas.
3. Q-15/Q-16 no se encontraron integradas o publicadas en las referencias inspeccionadas.
   No se modifican los archivos de Q-13 ni se inventa su flujo. La integración queda documentada.
4. La batería existente tiene cinco fallos relacionados con el catálogo ampliado a 118
   elementos. Se reprodujeron con los archivos de la base y se dejaron intactos.
5. El lint global presenta 5313 errores previos. Se compararon los diagnósticos de la base
   y la rama: sin diferencias. Los nuevos archivos pasan lint y formato.
6. Se ajustó el formato de los archivos nuevos con Prettier antes de confirmar cada cambio.
   Node puede advertir `MODULE_TYPELESS_PACKAGE_JSON`; no se cambió la configuración global
   de módulos, pues el loader de pruebas existente permite ejecutar el código real.

## Validación automática y humana

- Q-17: 45 pruebas aprobadas, 0 fallidas, con mocks; transformación del JSX real incluida.
- Módulo completo: 107 aprobadas y 5 fallidas; base: 62 aprobadas y los mismos 5 fallos.
- Swagger inspeccionado mediante GET público. No se probó una finalización real ni se modificó
  información de estudiantes en el backend.
- No hubo prueba manual en Expo, Android/iOS ni verificación humana de los resultados aún.

La revisión humana sigue **pendiente**: revisar contrato, cambios, mensajes y commits;
coordinar la conexión con Q-15/Q-16; ejecutar el recorrido en un dispositivo y contrastar una
respuesta real de una cuenta de prueba autorizada. No se registra aprobación humana ficticia
ni se considera terminada la historia de extremo a extremo.

Contrato, comandos y limitaciones: [Q-17-resultados-cuestionario.md](Q-17-resultados-cuestionario.md).
