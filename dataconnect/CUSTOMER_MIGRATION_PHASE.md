# Fase de preparación: identidad, inventario y lectura paralela

## Estado verificado (2026-12-11)
- Cloud Run privado, `/health` HTTP 200 autenticado, 403 sin IAM y 401 sin Firebase en `/v1/customers`.
- Cuenta de ejecución SQL con SELECT sobre ocho tablas y cero permisos de escritura comprobados.
- No se ha confirmado una lectura positiva de clientes con una membresía real.
- Firestore sigue siendo la fuente operativa; no desplegar cambios de esquema Data Connect a partir del esquema V1 del repositorio sin reconciliar primero el esquema V2 ya instalado.

## Inventario, sin modificar datos
Ejecutar desde una Cloud Shell autorizada, con el proyecto seguros-d1a86:

`node dataconnect/tools/customer-migration-audit.mjs`

El script lee las colecciones de clientes, miembros y emisiones en companies/main. Solo imprime recuentos; no crea registros, no imprime PII ni credenciales y no decide si se puede migrar. La lectura no es una instantánea atómica; repetir con las escrituras pausadas antes de una migración aprobada. Resolver los propietarios y creadores desconocidos sin inventar identidades, conservar los campos del expediente sin equivalente SQL, y preparar correspondencia Firestore ID → UUID para vínculos de pólizas, emisiones y archivos. Comparar totales, archivos y permisos antes de cualquier cambio de fuente.

## Identidad y acceso
Usar IDENTITY_PHASE.md e identity-plan.mjs. No crear ni activar departamentos, miembros ni permisos con datos supuestos. Confirmar nombre legal/visible de la empresa, catálogo de departamentos, roles, correos de ACOS Mail y UID Firebase verificado; revisar manualmente permisos por persona. No asumir que el propietario del expediente fue su creador. No convertir un rol legado automáticamente en un permiso SQL.

## Puente de lectura (no habilitado)
- `api/acos-sql-customers.py`: GET únicamente, token Firebase del usuario separado del token IAM de Cloud Run, URL fija, sin claves persistentes, sin caché, deshabilitado por defecto y fuera de producción. No se modifica el servidor SQL ni se abre IAM público.
- `src/sql/customerShadow.ts`: adaptador de lectura paralela sin conexión a los paneles actuales. Retorna disabled si no se habilita explícitamente, no altera UI ni Firestore, verifica sesión estable antes/después de la consulta.
- Pendiente: confirmar proyecto y equipo de Vercel, issuer, audiencia y claims OIDC. Configurar pool/provider de Workload Identity Federation exclusivo de ese proyecto y entorno de producción, restringido por claims de identidad inmutables cuando estén disponibles. Crear cuenta dedicada acos-vercel-invoker con roles/run.invoker exclusivamente en acos-sql-api, sin acceso a PostgreSQL/Firestore ni claves permanentes. Otorgar roles/iam.workloadIdentityUser solo al principal exacto, no al pool entero. Definir ACOS_SQL_WIF_PROVIDER con recurso completo //iam.googleapis.com/projects/373683427082/locations/global/workloadIdentityPools/.../providers/... .
- No activar ACOS_SQL_GATEWAY_ENABLED hasta validar límites de uso y protección contra abuso, WIF, membresías reales de prueba autorizadas y política de acceso. Validar que usuario sin membresía obtiene 403, revocado/no verificado 401, agente no ve cartera ajena, y administrador solo ve alcance autorizado. No activar adaptador en UI ni cambiar fuente sin comparación y aprobación.
- OIDC: https://vercel.com/docs/oidc y https://cloud.google.com/iam/docs/workload-identity-federation . No usar claves JSON.
