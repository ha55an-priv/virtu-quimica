# Rendimiento de un estudiante por lección

La ruta `QUIMICA_ROUTES.rendimientoEstudiante` se registra en la pila de una sesión
`DOCENTE`. El futuro listado de estudiantes puede abrirla desde esa pila:

```js
navigation.navigate(QUIMICA_ROUTES.rendimientoEstudiante, { cursoId, estudianteId });
```

Ambos identificadores deben ser enteros positivos seguros o sus cadenas decimales.
`cursoId` identifica el contexto de navegación. El servicio de rendimiento solo envía
`estudianteId` y el identificador de la lección elegida en el selector de Química.

| Solicitud                                                     | Uso                                                                           |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /contenidos/quimica`                                     | Unidades y lecciones de Química mediante el servicio de contenidos existente. |
| `GET /docente/estudiantes/:estudianteId/lecciones/:leccionId` | Reporte académico de solo lectura.                                            |

Ambas solicitudes usan la sesión JWT del cliente HTTP compartido. El control del rol en
la interfaz limita el acceso a la ruta. La autorización sobre el estudiante corresponde al
backend. Un 401 sigue el flujo existente de sesión rechazada y un 403 muestra acceso no autorizado.

El [Swagger de Virtu](https://backend-virtu.onrender.com/docs/) publica un ejemplo 200 con
`estadoLeccion`, `notaVigente`, `aprobado`, `aciertosTotales`, `desaciertosTotales`,
`fechaEjecucion` y `detallePreguntas`. El progreso se expresa mediante el estado de lección.
Las consultas de Postman confirmaron adicionalmente `fechaCompletado` en una lección
estudiada sin cuestionario e `intentosRealizados: 0` con `mensaje` para un cuestionario
sin actividad. Los campos opcionales se muestran según disponibilidad. Un 404 se presenta
como recurso no encontrado.

## Hallazgos del contrato verificado en Postman

| Gravedad | Reproducción                              | Comportamiento previo                                                             | Resultado esperado                                                       |
| -------- | ----------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Media    | Curso 1, estudiante 2, lección 4.         | El resumen mostraba «Estudiada» y omitía `fechaCompletado`.                       | Mostrar la fecha de finalización que entrega el servidor.                |
| Media    | Curso 1, estudiante 30001, lección 90001. | El resumen mostraba «Pendiente» y omitía el conteo cero y el mensaje del backend. | Distinguir un cuestionario aún sin intentos y conservar el cero oficial. |

## Validación manual en Expo Go

Las pruebas manuales de rendimiento individual en Expo Go se realizaron satisfactoriamente.
Los casos de referencia fueron una evaluación aprobada, una reprobada, una lección estudiada
sin cuestionario y un cuestionario sin intentos.

Se retiraron los accesos temporales de Inicio docente tras la validación. El punto de entrada
pendiente es el listado definitivo de estudiantes, que deberá invocar la ruta restringida a
`DOCENTE` con `cursoId` y `estudianteId`.
