# Fase de identidad y acceso SQL — V2

## Estado
El 4 de diciembre de 2026 el operador confirmó la migración V2, el despliegue del servicio y el diff exacto. Las cinco pruebas de invariantes V2 pasaron en su terminal Windows. No volver a desplegar desde main hasta sincronizar el esquema. Este cambio no altera el esquema ni conectores desplegados y no realiza escrituras SQL. Firestore sigue siendo la fuente operativa.

## Verificación de lectura real
En Google Cloud Shell (no requiere Firebase CLI ni descarga del emulador):
```bash
cd ~/acos-sql-setup
git fetch origin
git show origin/internal-sql-operational-v2:dataconnect/tools/sql-readiness.mjs > /tmp/acos-sql-readiness.mjs
node /tmp/acos-sql-readiness.mjs
```
La API REST executeGraphqlRead usa IAM; el script no imprime tokens, UIDs ni documentos. Informa presencia de filas, no recuentos exactos. La comprobación de administrador no demuestra autorización de usuarios finales. Si falla, revisar IAM o validar el query con el editor SQL Connect; no relajar permisos.

## Plan de inicialización empresarial
1. Verificar Company slug main y razón social real con dirección. No crear una compañía con un nombre legal inventado.
2. Validar las áreas y catálogo de permisos propuestos en identity-plan.mjs con Amy. No activar perfiles en SQL automáticamente.
3. Inventariar miembros Auth/Firestore por UID, correo verificado y cuenta habilitada. Importar sólo registros validados con cuenta de servicio autorizada. planMember produce una propuesta inactiva sin roles, nunca una escritura.
4. Revisar individualmente los permisos globales de dirección y los permisos específicos por área. No convertir correos o roles heredados en administración SQL por defecto.
5. Leer identidad mediante src/sql/identity.ts en una sesión real. El adaptador es de lectura, no está llamado por el panel ni sustituye las reglas actuales. No utilizar status available como autorización; únicamente indica que existe una membresía activa.
6. Diseñar operaciones por acción y alcance con verificaciones en el conector/backend y pruebas de aislamiento. Activar por módulo sólo después de reconciliar registros y verificar permisos en emulador y contra cuentas de prueba.

## Comandos locales Windows
```cmd
git pull --ff-only
node --test dataconnect/domain/invariants.test.mjs dataconnect/domain/identity-plan.test.mjs
npm install --no-audit --no-fund
npm run typecheck
```
No hace falta nuevo despliegue SQL para estos cambios de código. No ejecutar npm install si sólo se requiere la comprobación REST.

## Seguridad
El adaptador usa MyProfile y MyCompanyMemberships ya desplegados. Las operaciones se restringen por auth.uid en el servicio. El módulo no expone roles ni datos de otros usuarios. Se requiere prueba real de cambio de sesión, revocación y errores; no guardar el resultado en localStorage. Antes de integrar permisos operativos, obtener las asignaciones de alcance y rol activas en una transacción confiable. No exponer operaciones NO_ACCESS al navegador. El código de planificación no es un backend de autorización.

Referencia: https://firebase.google.com/docs/reference/sql-connect/rest/v1/projects.locations.services/executeGraphqlRead
