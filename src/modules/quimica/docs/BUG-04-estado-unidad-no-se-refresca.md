# BUG-04 — La etiqueta de progreso de la unidad no se actualiza

Estado: **reproducido, corregido y verificado en Expo Go**  
Rama: `bugfix/bug-04-refrescar-estado-unidad`  
Base: `development` (`743301c`).

## Reproducción y causa

Con una unidad pendiente que contiene una sola lección, se regresó de Q-17 con la actualización
oficial `{ leccionId, estado: 'ESTUDIADO' }`. Antes del arreglo, la lección cambiaba a
**Estudiada**, pero el árbol retenido seguía mostrando **Unidad pendiente**.

La respuesta fresca de la lección no incluye `estadoUnidad`. El cliente no debe inferir el
estado agregado; debe volver a consultar el árbol que lo calcula en el backend.

## Corrección

Al recibir una actualización canónica de progreso:

1. se aplica el estado oficial recibido a la lección;
2. se consulta otra vez `GET /contenidos/quimica`;
3. se muestra el árbol fresco, incluida la propiedad `estadoUnidad` informada por el servidor;
4. si falla la consulta, se presenta el error de carga existente y se permite reintentar.

No se deriva `estadoUnidad` desde el número de lecciones ni se modifica el backend.

## Regresión y verificación

La prueba `BUG-04: consulta el árbol actualizado y muestra el estadoUnidad oficial al volver de
Q-17` verifica que se hace una segunda consulta y que, con la respuesta oficial actualizada,
ambas etiquetas aparecen como **Estudiado/a**.

El usuario confirmó la prueba funcional desde Expo Go: “ya sale estudiada”. La captura no fue
adjuntada; la confirmación queda registrada en la conversación.
