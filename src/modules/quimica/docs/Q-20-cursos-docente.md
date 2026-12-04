# Q-20: cursos del docente

La app oficial se ejecuta desde la raíz. `InicioDocente` ofrece **Mis cursos**;
la pila registra `CursosDocente` exclusivamente para DOCENTE y la pantalla también
valida el rol antes de consultar. La flecha nativa vuelve a InicioDocente.

Contrato consultado el 3 de diciembre de 2026 en
[Swagger](https://backend-virtu.onrender.com/docs/swagger-ui-init.js):
`GET /api/docente/cursos`, Bearer JWT, sin parámetros ni paginación documentada.
Respuesta: `{ status: 'success', data: [{ id, nombre, colegio: { id, nombre }, totalEstudiantes }] }`.
La lista vacía es `data: []`; no se interpreta una respuesta malformada como ausencia.
Se validan identificadores enteros positivos seguros y duplicados. El servicio conserva
los datos y errores originales y reutiliza `httpClient`, su timeout y la sesión existente.

Comprobación real con cuenta de demostración pública: HTTP 200, dos cursos y campos
conformes a Swagger; sin JWT 401 y con rol ESTUDIANTE 403. No se alteraron datos.
No se dispone de un docente sin cursos: ese caso se verifica con fixture aislado.

La consulta se cancela al perder foco o desmontar; no hay polling ni reintentos
automáticos. Una nueva entrada o un reintento explícito realiza una consulta.
Red, timeout y errores de servidor permiten reintentar; 401 conserva el cierre de
sesión existente y 403 informa falta de permisos.

La selección conserva `curso.id`. El commit Q-20 confirma localmente la selección;
Q-21 sustituirá esa confirmación por navegación al listado real de estudiantes.

Pruebas automatizadas: contrato, cursos vacíos, formatos inválidos, IDs duplicados,
red, timeout, 401/403/500, carga, selección, ausencia de duplicación, reintento,
rol no autorizado y respuestas tardías tras perder foco/desmontar.
El arnés ejecuta componentes y hooks con transporte aislado; no sustituye Expo Go.
La navegación y el regreso nativo requieren además comprobación en celular.

Pruebas manuales de Expo Go: NO EJECUTADAS en esta sesión. No se cambian SecureStore,
autenticación, dependencias, backend ni `mobile/`.
