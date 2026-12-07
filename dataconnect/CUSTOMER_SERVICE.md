# Primer servicio operativo SQL: clientes

Estado: código de servidor en revisión, **no desplegado ni conectado al frontend**.

- customer-service.mjs utiliza PostgreSQL mediante una interfaz compatible con pg Pool, verifica el ID token con Firebase Admin (revocación incluida) y obtiene la membresía de la empresa main. Las operaciones no aceptan actor, propietario, empresa o rol desde el cliente.
- Lecturas paginadas: autorización global explícita customer.read.wide o customer.read.own con propiedad/asignación activa. Excluye clientes archivados/inactivos. Creación: permiso global customer.create; asignación al usuario autenticado, ID idempotente y auditoría en la misma transacción. No realiza edición/borrado.
- Por ahora se deniegan los permisos únicamente departamentales en esta API. Customer no posee departamento directo y se necesita decidir cómo acotar su cartera antes de habilitar lectura amplia departamental. No conceder roles globales para evitar este bloqueo.
- Los tests usan un cliente de base de datos simulado. No prueban SQL real, aislamiento efectivo ni integridad referencial. Antes de activar, confirmar columnas físicas (incluido company_member.user_firebase_uid), ejecutar consultas y pruebas en una base aislada con datos sintéticos, probar roles revocados, concurrencia e idempotencia, y revisar reglas de retención y permisos del rol SQL.
- Propuesta de runtime: backend de confianza en Cloud Run con Firebase Admin Auth y Cloud SQL Node.js Connector/IAM, no abrir PostgreSQL a Internet ni usar propietario de esquema como cuenta de ejecución. El pool y el endpoint HTTP se implementarán y probarán antes de desplegar. No provisionar recursos facturables sin autorización. Las operaciones existentes de SQL Connect se mantienen. Esta es una decisión preliminar, no un cambio de infraestructura aplicado.
- Firebase Auth y Firestore actuales permanecen activos. No se importan registros ni se habilitan permisos efectivos con este commit.
- No loguear tokens, consultas con PII, emails o nombres; la futura API debe devolver códigos genéricos para fallos inesperados. No propagar mensajes SQL al navegador. Para importación/actualización construir flujos separados con auditoría y validación; no reutilizar create como upsert.

Ejecutar pruebas: node --test dataconnect/domain/*.test.mjs dataconnect/backend/*.test.mjs

Referencias:
https://firebase.google.com/docs/auth/admin/verify-id-tokens
https://firebase.google.com/docs/auth/admin/manage-sessions
https://docs.cloud.google.com/sql/docs/postgres/connect-run
