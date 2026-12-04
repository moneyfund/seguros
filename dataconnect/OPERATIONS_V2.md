# ACOS SQL operativo v2 — propuesta de implementación (rama interna)

## Estado y límite
La instancia existente es `acos-enterprise-db`, base `acos_enterprise`, región `us-central1`, proyecto `seguros-d1a86`. La migración v1 fue confirmada por el operador; el despliegue del conector aún no ha sido verificado. No aplicar esta rama hasta comprobar el servicio v1 permanente. No crear otra instancia. No usar --force ni ejecutar migraciones concurrentes. La rama no cambia Firebase Auth, Firestore, Storage, UI o Vercel. Los datos existentes siguen siendo de Firestore.

## Modelo y decisiones
- Identidad: UID de Firebase, membresía activa, roles acumulables; permisos operativos por acción, distintos de la visibilidad del menú. CompanyMember.department conserva el departamento principal; MemberDepartment y DepartmentRoleGrant permiten múltiples áreas. MemberRole sólo se utilizará para permisos empresariales explícitamente globales. La dirección general es un privilegio especial aprobado por los propietarios, no un rol autoasignable. El personal de desarrollo no adquiere propiedad empresarial por defecto.
- Cada permiso se define con alcance explícito; no inferir permisos de un correo, URL, cargo, nombre o sección visible. La pertenencia activa a un departamento y el rol activo se verifican en servidor. La asignación a cartera no equivale automáticamente a autorización. Los roles globales y por departamento jamás cruzan compañías.
- Cliente y expediente: Customer, CustomerAssignment y Vehicle. No importar números de cédula sin política de tratamiento, cifrado y acceso acordada. Los archivos permanecen privados en Storage.
- Emisión: InsuranceProduct, ProductDocumentRequirement, IssuanceRequest, IssuanceRequirement, IssuanceAttachment y versiones. El agente registra expediente, vehículo y adjuntos, envía; Emisiones reclama, valida, devuelve o emite. La póliza oficial es independiente de la solicitud y se vincula tras validación del PDF. El backend aplica las transiciones existentes en src/issuanceWorkflow.ts. El estado EXTERNAL de origen no equivale a emitir ante una aseguradora.
- Renovación: PolicyRenewal referencia la póliza anterior, no sobrescribe el historial. La póliza vencida se calcula por fechas y estado; semáforo es una proyección, no una fuente de verdad.
- Finanzas: importes en centavos enteros, USD/NIO por separado, tasa en puntos básicos, redondeo explícito. CommissionCut/Line y CommissionPayment permiten separar el devengo del pago. Una comisión no debe incluirse dos veces en un corte. Los ajustes/retenciones y la distribución con aseguradoras requieren reglas aprobadas.
- Papelera: archivedAt, archivedBy y archiveReason. No exponer hard-delete. Purga definitiva sólo tras política de retención, verificación de dependencias, aprobación y auditoría. Las FK generadas por SQL Connect pueden aplicar CASCADE; prohibir borrados directos a operadores y revisar restricciones antes de producción.
- OperationalAudit y IssuanceTransition registran cambios; nunca guardar documentos, tokens o secretos en auditoría. Los eventos deben ser append-only en el backend, no sólo por convención.
- LegacyImport permite reconciliar IDs originales e impedir duplicados. No es una migración ejecutada.

## Matriz de acceso propuesta, pendiente de confirmar con dirección
| Perfil | Alcance | Acciones |
|---|---|---|
| Administración general | Empresa | Gestión global, permisos, auditoría, supervisión y buzones |
| Responsable de departamento | Departamento asignado | Gestión operativa de su área, buzón de su área; no puede elevar su rol |
| Colaborador | Registros asignados según área | Leer y operar dentro de permisos específicos |
| Agente | Cartera propia/asignación explícita | Registro, adjuntos, envío y consulta de sus pólizas y comisiones |
| Emisiones | Departamento | Reclamar, validar, devolver o emitir; sin permisos financieros implícitos |
| Finanzas | Departamento | Cortes, pagos y conciliación; acceso mínimo a datos de clientes |
| Cliente (etapa 2) | Expediente propio | Sin acceso en esta etapa |

Los nombres definitivos de áreas, responsables y permisos de Amy y su esposo se confirman antes de sembrar usuarios reales. No conceder privilegios en función de una lista pública de correos.

## API y transacciones
Conectores administrativos privados NO_ACCESS; Firebase Admin SDK sólo en backend con identidad de servicio. Verificar ID token y revocación, resolver UID, compañía y membresía activa a partir de datos confiables; no aceptar actor/tenant/rol/owner desde el navegador como autoridad. Resolver departamento del registro en servidor, no del body. Los módulos de invariantes son funciones puras, NO constituyen una API o barrera de seguridad.
Cada escritura: autorización, bloqueo o control de concurrencia por revisión, relectura y validación de todas las FK y pertenencia empresarial, escritura y auditoría en la misma transacción. Asegurar idempotencia. El almacenamiento de archivos no es transaccional con SQL: usar ruta privada aleatoria, verificar objeto, tipo/tamaño y propiedad, registrar versión y limpiar huérfanos de forma segura. No confiar en URLs descargables permanentes.
La v2 no añade operaciones de escritura al conector. Antes de exponer APIs, probar rechazo de otros departamentos, otros agentes, roles revocados, archivos incorrectos, duplicados y carreras concurrentes. Las restricciones de integridad entre compañía y referencias, validación de estados, no sobrepago concurrente y auditoría append-only deben implementarse y probarse en backend/DB; no se declaran garantizadas por este esquema.

## Migración sin pérdida
1. Confirmar v1: el datasource debe señalar la base con guion bajo, el indicador ephemeral debe dejar de ser true, y las consultas deben funcionar. No inferir éxito de la existencia de tablas.
2. Obtener respaldo autorizado y comprobar recuperación antes de datos reales; revisar limitaciones de la prueba y costos. Usar entorno de pruebas aislado, con datos ficticios; no copiar PII a GitHub.
3. Revisar el diff de v2, aprobar sólo cambios esperados, compilar con SQL Connect y generar SDK en entorno local. Validar FKs, índices, defaults, políticas y conectores. Sin deploy en paralelo.
4. Inventario de Firestore: companies/main/members, accessRequests, enterpriseClients, enterpriseIssuance, enterpriseCommissions (confirmar nombre exacto), documentos, papelera y actividad. Inventariar por separado colecciones antiguas/pilot; no mezclarlas con operaciones reales ni asumir que trial=true significa que todo es ficticio.
5. Importación en orden: compañía; usuarios Auth por UID; áreas/roles/permisos; membresías/asignaciones; aseguradoras y catálogo; clientes/vehículos; solicitudes, adjuntos e historial; pólizas; comisiones y pagos. Preservar ID origen en LegacyImport. Mantener estados/revisiones y fechas; no inventar valores ausentes. Las referencias faltantes se reportan y bloquean.
6. Validar conteos por colección y estado, vínculos, importes por moneda, Storage y muestras autorizadas. Repetir import sin duplicados. No registrar PII en logs.
7. Definir ventana corta de congelación de escrituras y reconciliar delta. Activar SQL módulo a módulo, un único origen de escritura por entidad. Mantener Auth y Storage. Firestore puede mantener notificaciones y Academy, no duplicar contabilidad.
8. Si falla la activación, detener nuevas escrituras SQL y reconciliar las operaciones SQL posteriores al corte antes de volver a Firestore. No cambiar a Firestore ciegamente. No eliminar colecciones originales.

## Comprobaciones locales
`node --test dataconnect/domain/invariants.test.mjs`
Compilación, emulador, pruebas de integración y diff SQL de v2 son puertas obligatorias antes de aplicar. No se han ejecutado migraciones v2 ni desplegado conectores nuevos desde esta rama.

Referencias oficiales:
https://firebase.google.com/docs/sql-connect/schemas-guide
https://firebase.google.com/docs/sql-connect/authorization-and-security
https://firebase.google.com/docs/sql-connect/manage-schemas-and-connectors
https://firebase.google.com/docs/sql-connect/admin-sdk
