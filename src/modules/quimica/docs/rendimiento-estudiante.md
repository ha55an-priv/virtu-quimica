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
`fechaEjecucion` y `detallePreguntas`. El progreso se expresa mediante el estado de
lección documentado. El reporte publica una fecha de ejecución y carece de un porcentaje
de progreso, un total de intentos y un historial de intentos. Para añadir esos indicadores,
se debe verificar su disponibilidad y escala con el backend. También falta confirmar
con una sesión autorizada la respuesta exacta para una lección sin actividad y el alcance
de los permisos por curso. Un 404 se presenta como recurso no encontrado.

## Prueba manual

1. Iniciar Expo y autenticarse con una cuenta docente de pruebas autorizada.
2. Desde una pantalla docente de desarrollo, invocar la navegación anterior con IDs reales
   del entorno de pruebas. El acceso permanente quedará a cargo del futuro listado.
3. Seleccionar una lección. Verificar los campos visibles contra el GET autenticado y repetir
   con una lección sin actividad. Cambiar de lección y volver con la flecha de la cabecera.
4. Probar desconexión y reintento. Con una cuenta estudiante, comprobar que la ruta no se registra.
