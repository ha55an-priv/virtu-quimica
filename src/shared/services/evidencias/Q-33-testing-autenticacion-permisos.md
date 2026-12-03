# Q-33 — Testing de autenticación y permisos por rol

Fecha: 2026-12-03  
Rama: `feature/q-33-testing-autenticacion-permisos-role`  
Base: `origin/development` en `ff3e74d`.

## Resultado

**10/10 pruebas automatizadas PASS** y **10/10 comprobaciones del backend real PASS**.
No se detectaron defectos reproducibles en la cobertura de esta historia. No se crea una
tarjeta BUG sin evidencia de un defecto.

Las pruebas contra backend se realizaron con las cuentas de prueba facilitadas, pero este
informe no contiene usuarios, contraseñas, tokens, datos completos de perfiles ni respuestas
con datos de estudiantes. Evidencia saneada: [Q-33-backend-real-2026-12-03.json](./Q-33-backend-real-2026-12-03.json).

## Backend real

Entorno: `https://backend-virtu.onrender.com/api`. Script reproducible:
[`scripts/verificar-api-q33.cjs`](../../../../scripts/verificar-api-q33.cjs).
El script requiere `Q33_STUDENT_USER`, `Q33_STUDENT_PASS`, `Q33_TEACHER_USER` y
`Q33_TEACHER_PASS` en el entorno. Nunca imprime esos valores ni tokens. Ejecuta login,
consultas de identidad/permisos y un login de contraseña errónea. No modifica progreso.

Salida observada:

```text
PASS ESTUDIANTE: login: HTTP 200; rol ESTUDIANTE
PASS DOCENTE: login: HTTP 200; rol DOCENTE
PASS credenciales incorrectas: HTTP 401
PASS ESTUDIANTE: restauración/identidad: GET /auth/me HTTP 200; rol ESTUDIANTE
PASS ESTUDIANTE: endpoint permitido: GET /estudiantes/progreso HTTP 200
PASS ESTUDIANTE: panel docente rechazado: GET /docente/cursos HTTP 403
PASS DOCENTE: restauración/identidad: GET /auth/me HTTP 200; rol DOCENTE
PASS DOCENTE: endpoint permitido: GET /docente/cursos HTTP 200
PASS DOCENTE: endpoint de estudiante rechazado: GET /estudiantes/progreso HTTP 403
PASS sesión cerrada/sin token: GET /docente/cursos sin Authorization HTTP 401
Q-33 API: todas las comprobaciones pasaron.
```

El login del backend y `GET /auth/me` validaron ambos roles en producción. Las pruebas de
restauración de la app verifican que el token queda almacenado y que el perfil no se acepta
hasta consultarlo a `/auth/me`.

## App y permisos por rol

`AppNavigator` elige una pantalla inicial según el rol autenticado. El panel
`RendimientoEstudiante` solo se registra para `DOCENTE`; las unidades reciben el rol real y
los servicios/consultas del backend aplican autorización independientemente de esa barrera
visual. La matriz cruzada en backend confirmó `403` en ambas direcciones para las rutas
consultadas.

La prueba automatizada de navegación comprueba estas condiciones en el código. No se hizo una
prueba visual interactiva en emulador/dispositivo.

## Persistencia, restauración y cierre

`src/shared/services/authService.test.cjs` prueba por cada rol:

- `signIn` guarda el token y lo coloca en el cliente HTTP;
- `restoreSession` lee el token, consulta `/auth/me` y devuelve el rol validado;
- `clearSession` elimina el token almacenado y lo limpia de memoria;
- perfiles con roles desconocidos no se guardan;
- credenciales erróneas no persisten sesión y conservan el rechazo `401`;
- no se intenta restaurar una sesión vacía ni una consulta abortada.

El cierre del backend es invalidación local: no hay endpoint de logout documentado/consumido.
Se verificó limpieza local en pruebas y rechazo `401` cuando no se envía token. No se revocó
ni se imprimió ningún token real.

## Pruebas automatizadas

```bash
node --test src/shared/services/authService.test.cjs
```

Resultado: **10 PASS**, incluyendo ambos roles, persistencia/restauración/cierre, credenciales
incorrectas, rol desconocido y registro condicional del panel docente.

## Bugs y límites

- **BUG-XX:** no se crea tarjeta; no se observaron fallos reproducibles en los escenarios
  ejecutados. Si aparece un defecto en una prueba visual o en un endpoint no cubierto, se
  registra en una tarjeta separada con la evidencia concreta.
- La comprobación real de `/docente/cursos` y `/estudiantes/progreso` cubre autorización del
  API para esos endpoints; no sustituye pruebas exhaustivas de cada endpoint protegido.
- No se realizó recorrido de UI en un dispositivo ni captura de pantalla. La evidencia
  adjunta es salida HTTP saneada y resultados automatizados.
- Solo se usaron operaciones de autenticación y GET; no se cambiaron registros ni avance.
