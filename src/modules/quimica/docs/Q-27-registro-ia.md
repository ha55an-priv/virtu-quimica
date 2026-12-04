# Sprint 2 — Registro de IA: Q-27

- Herramienta: Codex, trabajando en el repositorio local de Virtu Química.
- Fecha: 2026-12-01, America/La_Paz.
- Base: `development`, `dc9a2b28b9a765906731564fc042340f98ab814d`.

## Prompts e instrucciones

Se recibió el pedido adjunto «VIRTU QUÍMICA — SPRINT 2 — Q-27»: auditar funciones reales,
crear matriz, ejecutar pruebas locales/backend/Android, corregir defectos comprobados,
documentar evidencia y mantener pendiente la aprobación del equipo. No hacer push ni PR.

Ante la consulta inicial sobre recursos autorizados, el usuario confirmó que no había cuentas
de estudiante/docente ni dispositivo Android/emulador confirmados. Indicó continuar sin más
preguntas: pruebas locales, GET públicos sin cambios de datos, mocks solo en automatizadas,
casos autenticados BLOQUEADOS e instrucciones Android posteriores. Se respetó esa restricción.

## Código y documentos generados

- Matriz Q-27 y auditoría de accesibilidad real de funciones.
- Evidencia JSON de línea base y ejecución final, con resultados agregados, casos y hash del bundle.
- Harness de pruebas aisladas y 19 pruebas de módulos/JSX reales con HTTP, almacenamiento y
  primitivas nativas simulados. No es una implementación alternativa de la aplicación.
- Verificador público de solo GET, nueve pruebas de su seguridad/contrato con mocks y evidencia
  HTTP real separada, sin cuerpos privados ni credenciales.
- Corrección de cinco expectativas antiguas en tres archivos de pruebas del catálogo.
- Informe técnico y registro presente. No se crearon pantallas o datos ficticios de producción.

## Problemas detectados y tratamiento

1. Q-16/Q-17 están fusionadas, pero faltan Q-15 y el acceso desde lecciones. No se confundió
   la integración del código con una funcionalidad accesible desde la navegación principal.
2. Los cinco fallos del catálogo seguían presentes en la base. Se ajustaron a la colección
   versionada de 118, preservando referencias y reglas de contrato, sin cambiar el JSON real.
3. El lint actual era 7581, no el valor histórico 5313. Se midió de nuevo y terminó en 7293
   por el formato de archivos de prueba afectados; no se introdujeron diagnósticos nuevos.
4. El verificador procesa Swagger como JSON, sin ejecutar su JavaScript. Se reforzó y probó
   el caso HTTP 200 con contrato malformado: no puede confundirse con una comprobación correcta.
5. Se corrigieron una ruta provisional de un test y un import auxiliar sin uso antes de
   confirmar sus cambios. Una nota JSON generada mediante stdin de PowerShell perdió tildes;
   se corrigió su codificación sin alterar la línea base numérica.
6. Expo pudo leer configuración y exportar Android. No se afirmó instalación, ejecución Hermes,
   prueba visual ni captura inexistente. ADB/SDK y dispositivo autorizado siguen pendientes.

## Validación realizada

- Automatización: 180 aprobadas, 0 fallidas, 0 omitidas, incluyendo 28 pruebas nuevas.
- Retest del defecto: 25/25; cinco fallos reproducidos antes y cero después.
- HTTP público real: Swagger 200, seis GET protegidos anónimos 401 y contrato inspeccionado.
- Bundle Android real generado por Metro, con tamaño/hash en evidencia final.
- Mocks identificados expresamente. Tokens, perfiles y entradas sintéticos de pruebas no son
  credenciales reales ni se usaron para llamar al backend.

## Validación humana y aprobación

El usuario confirmó los límites de autorización; no confirmó resultados manuales ni aprobó
la candidata. **Veinte casos manuales permanecen BLOQUEADOS y la aprobación del equipo PENDIENTE.**
Falta ejecutar en Android los recorridos disponibles, contrastar permisos y datos con cuentas
autorizadas, completar integraciones y revisar datos educativos. No se registran firmas,
capturas, resultados de backend autenticado o aprobaciones ficticias.

Ver [informe](Q-27-informe-pruebas.md), [plan](Q-27-plan-pruebas.md) y sus evidencias vinculadas.
