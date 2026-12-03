# Q-32 — Registro de asistencia con IA

Fecha: 2026-12-02, America/La_Paz. Herramienta: Codex en el repositorio local.
Base: `development`, `b689299775a2abbe7c2b22311f2ff13e312ca50c`.

## Solicitud y límites

El usuario adjuntó «VIRTU QUÍMICA — Q-32 — TESTING FUNCIONAL DEL PANEL DOCENTE»:
actualizar referencias, crear rama desde development, comprobar dependencias, auditar
código/contratos, preparar matriz, añadir pruebas del código disponible y registrar resultados
y defectos en commits pequeños. No hacer push, PR, merge o incorporar trabajo pendiente.

Se mantuvo la restricción previa de no usar cuentas o Android no autorizados. No se pidieron
credenciales ni se utilizaron las de Swagger. El plan manual permanece bloqueado; los mocks
solo se usan en pruebas unitarias/componentes y no sustituyen evidencia real.

## Trabajo generado

- Plan, auditoría y matriz con precondiciones, pasos, esperado/obtenido, estado y evidencia.
- Snapshot mínimo de PR/dependencias y resultados de la base, sin información personal.
- Evidencia pública sanitizada de Swagger y dos GET anónimos, sin valores de ejemplos.
- 25 pruebas sobre servicios, pantallas y navegación reales, con helper de hooks/primitivas
  aislados. Se simulan Axios y SecureStore; no se crean pantallas, endpoints o aplicación alternativos.
- Informe inicial, evidencia final resumida y BUG-01 listo para registro manual en Trello.

## Verificación y decisiones

- La consulta inicial de búsqueda de PR no incluía todas las entregas del equipo; se
  contrastó con la colección REST sin filtro de autor antes de determinar dependencias.
- Q-22 está integrada y registrada por rol, pero no accesible desde cursos/estudiantes.
  Q-31 no se declara poblada ni vacía sin acceso autorizado a sus datos.
- Base: 182 tests, 177 aprobados y cinco fallidos. Final: 207, 202 aprobados y los mismos
  cinco fallos. Q-32: 25/25. No se corrigieron pruebas de compañeros ni se importó Q-27 abierta.
- HTTP real: Swagger 200, dos GET anónimos 401 y contrato inspeccionado. Ningún login,
  GET autenticado, escritura académica o prueba de permisos de curso ejecutado realmente.
- El helper no es un renderer React Native; no certifica navegación, ciclo de vida nativo,
  persistencia de SecureStore o interacción Android.

## Validación humana

M01–M16, comparación autenticada, datos Q-31 y aprobación del equipo PENDIENTES.
No hay capturas Android, tarjetas Trello creadas ni aprobación ficticia. Los identificadores,
textos y entradas de los tests son sintéticos y se mantienen separados de la evidencia pública.
Revisar el código y repetir el plan sobre las integraciones aprobadas antes de cerrar Q-32.
