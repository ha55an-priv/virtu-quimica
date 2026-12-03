# Q-14 — Registrar y consultar progreso académico

Responsable: Randall · Rama: `feature/q-14-progreso-academico` · Base: `origin/development`
(`ca32c7e`) · Verificación real: 2026-12-02.

## 1. Alcance

Se muestra el progreso oficial por lección, se permite marcar una lección sin cuestionario
desde la cuenta `ESTUDIANTE` y se aplica el estado fresco que Q-17 obtiene al volver de un
cuestionario. El servidor sigue siendo la única fuente de verdad: la aplicación no calcula
aprobación, porcentajes ni estados.

| Archivo                                     | Cambio                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------- |
| `services/contenidoMappers.js`              | Conserva `estado`, `estadoUnidad` y `estadoEstudiante`; normaliza desconocidos.  |
| `services/progresoLeccion.js`               | Reglas puras de presentación y aplicación del estado confirmado por la API.      |
| `services/progresoLeccionService.js`        | `POST /lecciones/:id/marcar-estudiado` con el `httpClient` central.              |
| `components/EstadoProgresoLeccion.jsx`      | Insignia de solo lectura: `Pendiente`, `Pendiente · cuestionario` o `Estudiada`. |
| `screens/UnidadesLeccionesScreen.jsx`       | Muestra el estado de la unidad y de cada lección; aplica actualizaciones.        |
| `screens/LeccionDetalleScreen.jsx`          | Muestra el progreso y permite marcar una lección sin cuestionario.               |
| `navigation/AppNavigator.jsx`               | Entrega el rol de la sesión a la pantalla de unidades y lecciones.               |
| `scripts/verificar-api-q14.cjs`             | Prueba de integración real sin imprimir credenciales ni token.                   |
| `__tests__/progresoLeccion.test.mjs`        | 10 pruebas puras de estados y reglas de presentación.                            |
| `__tests__/progresoLeccionService.test.mjs` | 4 pruebas del contrato HTTP y del transporte inyectable.                         |
| `tests/LeccionDetalleScreen.test.cjs`       | 5 pruebas del JSX real con hooks y HTTP simulados.                               |
| `tests/UnidadesLeccionesScreen.test.cjs`    | 3 pruebas del listado, la insignia y la integración con Q-17.                    |

No se modifica el backend. No se publican credenciales, tokens ni `.env`.

## 2. Contrato real comprobado

Fuente: Swagger del backend y pruebas autenticadas contra
`https://backend-virtu.onrender.com/api`.

| Operación                              | Respuesta real usada por Q-14                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `GET /contenidos/quimica`              | `unidad.estadoUnidad` y `leccion.estado` con `PENDIENTE`/`ESTUDIADO`.                      |
| `GET /lecciones/:id`                   | `estadoEstudiante` con `PENDIENTE`/`ESTUDIADO`; incluye `tieneCuestionario`.               |
| `POST /lecciones/:id/marcar-estudiado` | Sin cuerpo. `200` con `data.estado: "ESTUDIADO"`, `leccionId`, `unidadCompletada` y fecha. |
| `POST /lecciones/:id/marcar-estudiado` | `400` si la lección tiene cuestionario: debe aprobarse con al menos 4 aciertos de 5.       |
| `POST /intentos/:id/finalizar`         | Al aprobar, el backend marca la lección; Q-17 consulta después `GET /lecciones/:id`.       |

Evidencia de la prueba real inicial, sin datos personales:

```text
POST /lecciones/4/marcar-estudiado -> 200, estado ESTUDIADO
GET  /lecciones/4                 -> 200, estadoEstudiante ESTUDIADO
GET  /contenidos/quimica          -> 200, la lección 4 aparece ESTUDIADO
POST /lecciones/2/marcar-estudiado (Cálculo, con cuestionario) -> 400
POST /lecciones/999999/marcar-estudiado -> 404
POST /lecciones/4/marcar-estudiado sin token -> 401
```

La lección real usada en la prueba quedó persistida como `ESTUDIADO` en la cuenta de prueba.
Una segunda ejecución del script no la vuelve a marcar porque ya no está `PENDIENTE`.

## 3. Mapeo y reglas

| API                                           | Modelo de la app           | Decisión                                                   |
| --------------------------------------------- | -------------------------- | ---------------------------------------------------------- |
| `leccion.estado`                              | `leccion.estado`           | Se conserva solo `PENDIENTE`/`ESTUDIADO`.                  |
| `unidad.estadoUnidad`                         | `unidad.estadoUnidad`      | Se muestra como resumen de la unidad, sin recalcularla.    |
| `detalle.estadoEstudiante`                    | `detalle.estadoEstudiante` | Se presenta tal como lo devuelve el servidor.              |
| Estado no reconocido                          | `null`                     | No se inventa ni se convierte en aprobado.                 |
| `respuesta.data.estado` de `marcar-estudiado` | Confirmación `ESTUDIADO`   | Debe coincidir con el `leccionId` solicitado.              |
| `unidadCompletada`                            | Informativo                | Se valida su tipo, pero no se usa para calcular el avance. |

`puedeMarcarLeccion` exige simultáneamente:

1. rol `ESTUDIANTE`;
2. `tieneCuestionario === false`;
3. estado oficial `PENDIENTE`.

El botón no aparece en cuentas `DOCENTE` ni en lecciones evaluadas. Si el backend rechaza el
marcado, la interfaz muestra el mensaje y conserva el estado anterior.

## 4. Flujo de interfaz

1. `UnidadesLeccionesScreen` consulta el contenido real y pinta una insignia por lección.
2. Al abrir una lección, `LeccionDetalleScreen` consulta `GET /lecciones/:id` y muestra su
   `estadoEstudiante`.
3. Si la lección es marcable, el botón `Marcar como estudiada` llama al servicio central.
4. Solo se aplica el `ESTUDIADO` que devolvió el `POST`; el listado se actualiza con ese valor.
5. Al reconsultar la lección o el contenido, el estado se vuelve a leer del backend.

El doble toque está protegido con una referencia síncrona para no enviar dos `POST`.

## 5. Integración con Q-17 (cuestionario)

Q-17 ya consulta `GET /lecciones/:id` antes de regresar del cuestionario y entrega esa lección
fresca a su callback `onVolver`. Q-14 no duplica esa consulta ni convierte el resultado del
intento en progreso local.

- `aplicarLeccionActualizada(contenido, leccion)` aplica únicamente `estadoEstudiante` al
  listado cuando coincide el `id`.
- `UnidadesLeccionesScreen` acepta la prop opcional `leccionActualizada`; el dueño del
  intento puede pasarla al volver del cuestionario:

```jsx
<UnidadesLeccionesScreen leccionActualizada={leccionConsultadaPorQ17} />
```

Q-15/Q-16 todavía no ofrecen un recorrido de cuestionario montado en la navegación. Q-14 deja
el punto de integración preparado, pero no crea intentos ni pantallas de inicio de cuestionario.

## 6. Pruebas

### Puras y de pantalla (sin red)

```bash
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test \
  src/modules/quimica/__tests__/progresoLeccion.test.mjs \
  src/modules/quimica/__tests__/progresoLeccionService.test.mjs \
  src/modules/quimica/tests/LeccionDetalleScreen.test.cjs \
  src/modules/quimica/tests/UnidadesLeccionesScreen.test.cjs
```

Resultado: **22 PASS**. Cubren estados desconocidos, rol, lección evaluada, aplicación del
estado confirmado, listado con insignias, inyección de Q-17, `400`, `401`, `403`, `404`, red y
contrato HTTP inválido.

### Backend real

```bash
# Credenciales de prueba en el entorno; nunca se versionan ni se imprimen.
VIRTU_USER=... VIRTU_PASS=... node scripts/verificar-api-q14.cjs
```

Resultado de la última ejecución:

```text
PASS: autenticación real (token no impreso)
PASS: estados de lección PENDIENTE/ESTUDIADO informados por el servidor
PASS: no hay lecciones PENDIENTES sin cuestionario; no se modificó el progreso
PASS: una lección con cuestionario rechaza el marcado manual con 400
PASS: una lección inexistente responde 404
```

### Regresiones

Las pruebas de Q-16 y Q-17 siguen pasando. La suite completa del módulo conserva **5 fallos
previos de catálogo** (`catalogoElementos`, `integracionCatalogo`, `verificacionRfQ09`) que
esperan el subconjunto anterior de 10 elementos y no tocan archivos de Q-14.

### Calidad

```bash
npx prettier --check <archivos tocados>
npx eslint <archivos tocados>
```

Ambos pasan en los archivos de Q-14.

## 7. Estado y límites

- Lección sin cuestionario marcable: **sí**, desde una cuenta `ESTUDIANTE`.
- Estado visible y persistido al reconsultar: **sí**, confirmado contra el backend real.
- Lección con cuestionario: **no** se puede marcar a mano; exige aprobar la evaluación.
- Progreso posterior al cuestionario: **integrado mediante Q-17**; falta que Q-15/Q-16 se
  monten en la navegación real.
- Porcentaje global (`GET /estudiantes/progreso`): lo agrega
  [Q-14b](Q-14b-progreso-global.md), mostrando el valor calculado por el servidor.
