# Q-14b — Progreso global del estudiante

Responsable: Randall · Rama: `feature/q-14b-progreso-global` · Base: `development`
(`b689299`) · Verificación real: 2026-12-03.

Extiende [Q-14](Q-14-progreso-academico.md): además del estado por lección, muestra el
resumen global que **calcula el servidor** con `GET /estudiantes/progreso`. No se recalcula
ningún porcentaje en el cliente.

## 1. Contrato real comprobado

Fuente: Swagger del backend y una llamada autenticada contra
`https://backend-virtu.onrender.com/api` el 2026-12-03.

| Operación                   | Respuesta real                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /estudiantes/progreso` | `200` con `{ status: "success", data: { totalLecciones, totalEstudiadas, porcentajeGlobal, leccionesEstudiadasIds } }` |
| Sin token                   | `401`                                                                                                                  |

Copia saneada de la respuesta observada en la cuenta de prueba:

```json
{
  "status": "success",
  "data": {
    "totalLecciones": 9,
    "totalEstudiadas": 9,
    "porcentajeGlobal": 100,
    "leccionesEstudiadasIds": [6, 1, 5, 2, 60001, 60002, 60003, 3, 4]
  }
}
```

Notas del contrato:

- `totalLecciones` y `totalEstudiadas` son enteros no negativos y
  `totalEstudiadas <= totalLecciones`.
- `porcentajeGlobal` es un número entre 0 y 100; puede ser entero (`100`) o decimal (`88.9`).
- `leccionesEstudiadasIds` son enteros positivos sin duplicados.
- El resumen es del estudiante autenticado y **abarca todas las materias**, no solo Química.

## 2. Archivos

| Archivo                                        | Cambio                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------- |
| `services/progresoEstudiante.js`               | Validación del contrato, formato y mensajes de error; no recalcula nada.         |
| `services/progresoEstudianteService.js`        | `GET /estudiantes/progreso` con el `httpClient` central y transporte inyectable. |
| `components/ResumenProgresoGlobal.jsx`         | Tarjeta de solo lectura con porcentaje, barra y totales.                         |
| `screens/UnidadesLeccionesScreen.jsx`          | Carga el resumen solo para `ESTUDIANTE` y lo refresca tras cambios.              |
| `scripts/verificar-api-q14b.cjs`               | Verificación real de solo lectura, sin imprimir credenciales ni token.           |
| `__tests__/progresoEstudiante.test.mjs`        | 6 pruebas puras del contrato y la presentación.                                  |
| `__tests__/progresoEstudianteService.test.mjs` | 3 pruebas del transporte y los rechazos.                                         |
| `tests/UnidadesLeccionesScreen.test.cjs`       | 2 pruebas nuevas del resumen y del aislamiento por rol.                          |

## 3. Reglas de presentación

- El porcentaje se muestra tal como llegó: `100` → `100%`, `33.3` → `33.3%`. No se redondea
  ni se deriva de `totalEstudiadas / totalLecciones`.
- La suscripción se limita a `rol === "ESTUDIANTE"`; un `DOCENTE` no llama al endpoint.
- Un estado de contrato inválido no se convierte en ceros: se muestra un error y no se pinta
  la tarjeta.
- Si la consulta falla, el listado de unidades y lecciones sigue funcionando.

## 4. Refresco

El resumen se vuelve a consultar cuando:

1. se monta la pantalla para una cuenta `ESTUDIANTE`;
2. se marca una lección como estudiada (Q-14);
3. cambia la lección fresca que Q-17 entrega al volver de un cuestionario.

Nunca se modifica el porcentaje localmente: siempre se vuelve a pedir al servidor.

## 5. Pruebas

```bash
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test \
  src/modules/quimica/__tests__/progresoEstudiante.test.mjs \
  src/modules/quimica/__tests__/progresoEstudianteService.test.mjs \
  src/modules/quimica/tests/UnidadesLeccionesScreen.test.cjs
```

Resultado: **14 PASS** (incluye las 3 pruebas previas del listado). Cubren respuesta válida,
porcentaje sin recalcular, totales incoherentes, ids duplicados o inválidos, errores de sesión,
permisos y red, y el hecho de que un docente no consulta el resumen.

### Backend real

```bash
VIRTU_USER=... VIRTU_PASS=... node scripts/verificar-api-q14b.cjs
```

Resultado de la última ejecución:

```text
PASS: autenticación real (token no impreso)
PASS: totales oficiales (9/9 lecciones estudiadas)
PASS: porcentajeGlobal oficial 100 (calculado por el servidor)
PASS: 9 id(s) de lecciones estudiadas informados por el servidor
PASS: sin token responde 401
```

El script es de solo lectura: no marca lecciones, no inicia intentos ni altera el progreso.

## 6. Límites

- El resumen global ya existía en el backend; esta entrega solo lo consulta y lo presenta.
- No se usa para calcular el estado de una lección ni para aprobar cuestionarios.
- La verificación visual en dispositivo (TalkBack/VoiceOver, barra de progreso) queda
  pendiente, como en el resto del módulo.
