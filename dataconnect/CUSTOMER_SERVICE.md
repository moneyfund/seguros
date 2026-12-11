# Primer servicio operativo SQL: clientes

Estado: servicio desplegado en Cloud Run en modo solo lectura; acceso HTTP externo pendiente de validación. **No conectado al frontend**.

- customer-service.mjs utiliza PostgreSQL mediante una interfaz compatible con pg Pool, verifica el ID token con Firebase Admin (revocación incluida) y obtiene la membresía de la empresa main. Las operaciones no aceptan actor, propietario, empresa o rol desde el cliente.
- Lecturas paginadas: autorización global explícita customer.read.wide o customer.read.own con propiedad/asignación activa. Excluye clientes archivados/inactivos. Creación: permiso global customer.create; asignación al usuario autenticado, ID idempotente y auditoría en la misma transacción. No realiza edición/borrado.
- Por ahora se deniegan los permisos únicamente departamentales en esta API. Customer no posee departamento directo y se necesita decidir cómo acotar su cartera antes de habilitar lectura amplia departamental. No conceder roles globales para evitar este bloqueo.
- Los tests usan un cliente de base de datos simulado. No prueban SQL real, aislamiento efectivo ni integridad referencial. Antes de activar, confirmar columnas físicas (incluido company_member.user_firebase_uid), ejecutar consultas y pruebas en una base aislada con datos sintéticos, probar roles revocados, concurrencia e idempotencia, y revisar reglas de retención y permisos del rol SQL.
- Propuesta de runtime: backend de confianza en Cloud Run con Firebase Admin Auth y Cloud SQL Node.js Connector/IAM, no abrir PostgreSQL a Internet ni usar propietario de esquema como cuenta de ejecución. El pool y los endpoints HTTP están implementados en backend/runtime.mjs y backend/http-api.mjs, con pruebas locales de transporte. No provisionar recursos facturables sin autorización. Las operaciones existentes de SQL Connect se mantienen. El runtime tiene modo disabled por defecto y no realiza cambios de infraestructura.
- Firebase Auth y Firestore actuales permanecen activos. No se importan registros ni se habilitan permisos efectivos con este commit.
- No loguear tokens, consultas con PII, emails o nombres; la futura API debe devolver códigos genéricos para fallos inesperados. No propagar mensajes SQL al navegador. Para importación/actualización construir flujos separados con auditoría y validación; no reutilizar create como upsert.

Ejecutar pruebas: node --test dataconnect/domain/*.test.mjs dataconnect/backend/*.test.mjs

Referencias:
https://firebase.google.com/docs/auth/admin/verify-id-tokens
https://firebase.google.com/docs/auth/admin/manage-sessions
https://docs.cloud.google.com/sql/docs/postgres/connect-run

## Runtime aislado (Cloud Run, pendiente de activación)

- Construir desde `dataconnect/backend` (Dockerfile y lockfile propios). `npm ci && npm test` en ese directorio. No instalar el SDK Admin en el frontend.
- Variables: `ACOS_SQL_MODE=disabled|read-only|read-write` (disabled por defecto), `ACOS_FIREBASE_PROJECT`, `ACOS_SQL_INSTANCE` (proyecto:región:instancia), `ACOS_SQL_DATABASE`, `ACOS_SQL_IAM_USER`, `ACOS_SQL_IP_TYPE=PRIVATE|PUBLIC|PSC` (PRIVATE por defecto), `ACOS_SQL_ORIGINS` (orígenes HTTPS exactos separados por coma) y `PORT`. No usar claves descargadas ni contraseñas. El servicio usa ADC y autenticación IAM de PostgreSQL.
- GET /health es únicamente una comprobación de vida y es la ruta canónica de Cloud Run. Se mantiene /healthz como alias interno temporal para compatibilidad con sondeos anteriores; no usarlo públicamente porque Cloud Run reserva algunas rutas terminadas en z (https://cloud.google.com/run/docs/known-issues#reserved_url_paths). Configurar el sondeo HTTP de arranque con /health. GET /v1/customers?limit=50&after=UUID y POST /v1/customers requieren Firebase ID token; las respuestas son no-cache. POST solo está disponible en modo read-write. No existen endpoints de importación, edición ni borrado.
- Antes de habilitar: comprobar red privada/PSC y conectividad, identidad de servicio dedicada, Cloud SQL Client + Instance User, permisos mínimos PostgreSQL, y permiso para consultar usuarios de Firebase Auth y verificar revocación. No usar roles de propietario, administrador SQL ni credenciales del esquema.
- Validar en entorno aislado la correspondencia de columnas, membresías activas, permisos, concurrencia, trazabilidad y revocación. Habilitar solo lectura primero, con identidades de prueba; ningún acceso departamental ni importación masiva hasta aprobar la matriz de permisos. Mantener Firestore como fuente operativa hasta reconciliar datos y aprobar el corte. No usar doble escritura automática.

