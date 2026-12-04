# Q-21: estudiantes por curso e integración del panel

## Contrato y comportamiento

Verificado el 3 de diciembre de 2026 en
[Swagger](https://backend-virtu.onrender.com/docs/swagger-ui-init.js) y mediante
consultas al backend con las cuentas de demostración públicas. No se usaron cuentas
privadas, ni se registraron usuarios, ni se modificaron datos académicos.

`GET /api/docente/cursos/{cursoId}/estudiantes` requiere Bearer JWT y un curso
asignado al docente. No hay paginación documentada. Respuesta 200:

```js
{
  status: 'success',
  data: {
    curso: { id, nombre },
    totalEstudiantes,
    estudiantes: [{
      estudianteId, nombreCompleto, username,
      totalUnidades, unidadesEstudiadas, porcentajeAvance, promedioNotas
    }]
  }
}
```

Los nombres anteriores son campos del contrato, no variables de producción ni datos
de ejemplo ejecutables. El servicio conserva el objeto oficial. La pantalla muestra
identidad y usuario; no recalcula ni inventa métricas académicas.

Se valida `cursoId` con el validador existente de enteros positivos seguros; se
rechazan IDs ausentes, decimales, negativos, rutas y cadenas no canónicas antes de
consultar. La respuesta debe identificar el mismo curso y contener un array con
`estudianteId` válido y único. Una respuesta malformada produce error, nunca una
lista vacía ficticia. `data.estudiantes: []` sí representa un curso vacío.

La pantalla cancela al perder foco o desmontarse, ignora respuestas tardías y cambia
la key de la consulta al cambiar de curso: no reutiliza las filas del curso anterior.
Los errores de red, timeout y servidor ofrecen reintento; 400, 401, 403 y 404 muestran
mensajes específicos. Un 401 sigue el cierre de sesión ya implementado.

## Flujo e integración Q-22

InicioDocente → Mis cursos → EstudiantesCurso (`cursoId: curso.id`) →
RendimientoEstudiante (`cursoId`, `estudianteId`) → selector existente de lección →
reporte existente. Las tres rutas son exclusivas para DOCENTE. El botón nativo de
regreso conserva la pila; **Salir** invoca el cierre de sesión existente.

Q-22 acepta números o cadenas decimales enteras positivas seguras. Su servicio usa
`GET /docente/estudiantes/{estudianteId}/lecciones/{leccionId}`; `cursoId` conserva
contexto de navegación. No se modifican su pantalla, cálculos ni servicios. Hassan
no necesita ajustes de contrato para recibir esta selección.

## Evidencia real del backend

| Consulta                                           | Resultado observado                                           |
| -------------------------------------------------- | ------------------------------------------------------------- |
| Login público de demostración DOCENTE y ESTUDIANTE | 200, roles correspondientes                                   |
| Cursos con JWT docente                             | 200, dos cursos; campos conforme a Swagger                    |
| Estudiantes del primer curso                       | 200, cinco estudiantes; campos conforme a Swagger             |
| Estudiantes del segundo curso                      | 200, array vacío                                              |
| Ambos listados sin JWT                             | 401                                                           |
| Ambos listados con JWT estudiante                  | 403                                                           |
| Estudiantes de curso inexistente `999999999`       | 403, no 404                                                   |
| Estudiantes de curso `0`                           | 403                                                           |
| Estudiantes de curso textual `abc`                 | 500: incidencia backend; la app lo bloquea antes de consultar |

Swagger documenta 200 y 403 para estos endpoints; no publica esquemas completos
para todos los errores. Los 400/404/500, errores de red y timeout se verifican con
transporte aislado, sin atribuir al backend respuestas que no se observaron.
No existe un bloqueo de estos endpoints para los flujos válidos.

## Pruebas reproducibles

Desde la raíz, en PowerShell:

```powershell
node --import ./src/modules/quimica/__tests__/registrarJsonLoader.mjs --test src/modules/quimica/__tests__/cursosDocente.test.mjs src/modules/quimica/__tests__/estudiantesCurso.test.mjs src/modules/quimica/__tests__/panelDocenteJwt.test.mjs src/modules/quimica/tests/CursosDocenteScreen.test.cjs src/modules/quimica/tests/EstudiantesCursoScreen.test.cjs src/modules/quimica/tests/PanelDocenteNavigation.test.cjs
```

El arnés ejecuta componentes, efectos y servicios reales con módulos nativos y
transporte aislados. Comprueba carga, vacío, errores HTTP, red, timeout, reintentos,
parámetros ausentes/inválidos, selección, ambos IDs, rol, cancelación, respuestas
tardías, cambio de curso y solicitudes únicas por entrada. El test JWT usa el
cliente Axios real con adaptador aislado y prueba su interceptor existente.

La prueba de navegación comprueba el registro real del navegador y las props de
las pantallas. No equivale a pulsar Atrás físicamente en un teléfono.

La suite existente de Q-22 se ejecuta junto a las nuevas pruebas.
La ejecución específica final aprobó 53/53 pruebas: 41 de estas tarjetas/integración
y 12 existentes de Q-22. Q-20 se verificó con 14/14 antes de crear su commit.

La suite global
presenta cinco fallos preexistentes del catálogo, observados antes de implementar
Q-20: expectativas de 10 elementos frente a una fuente de 118, metadatos de alcance
y opcionales de Ne. Archivos: `catalogoElementos.test.mjs` (dos),
`integracionCatalogo.test.mjs` (uno), `verificacionRfQ09.test.mjs` (dos).

ESLint de los archivos de ambas tarjetas: sin errores. ESLint global: FALLIDO,
9372 errores preexistentes de formato CRLF y otras reglas, incluidos imports no
resueltos y un efecto de `mobile/src/hooks/use-color-scheme.web.ts`. No se corrigen
archivos ajenos ni se instalan dependencias. Git diff --check: sin errores.

Exportación Android con Metro y Hermes: APROBADA (919 módulos), usando
`npx.cmd expo export --platform android --output-dir "$env:TEMP/virtu-q20-q21-android"`.
Los artefactos están fuera del repositorio. El primer intento fue bloqueado por
permisos del sandbox para Hermes; el intento autorizado terminó correctamente.

## Validación pendiente en Expo Go

No se dispone de dispositivo controlable ni de adb en PATH: pruebas manuales
NO EJECUTADAS. Compilar y ejecutar pruebas aisladas no confirma experiencia visual,
persistencia nativa ni navegación física. Desde la raíz:

```powershell
npm.cmd start -- --go
```

Escanear el QR desde Expo Go con celular y equipo en la misma red. Validar:

1. DOCENTE: Mis cursos, tarjetas, estudiantes del curso con registros y curso vacío.
2. Seleccionar estudiante, elegir lección y consultar el reporte existente Q-22.
3. Atrás: rendimiento → estudiantes → cursos → InicioDocente.
4. Abrir/cerrar rápidamente cursos y comprobar ausencia de filas anteriores.
5. Cortar conexión, verificar error y reintentar tras recuperarla.
6. Cerrar/reabrir app y comprobar restauración nativa de sesión.
7. Salir y entrar como ESTUDIANTE: sin acceso docente; lecciones y catálogo disponibles.
8. Contraste, lector de pantalla, texto ampliado y desplazamiento en pantalla pequeña.

Se mantienen la autenticación y SecureStore existentes, sin soporte web ni cambios
en `mobile/`. Los dos commits son exclusivamente locales; no se realiza push ni PR.
