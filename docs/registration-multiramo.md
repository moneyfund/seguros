# Registro multirramo: requisitos y habilitación
Fuente funcional: PARAMETROS.pdf, cuatro páginas, proporcionado por ACOS el 6 de diciembre de 2026. Las referencias de diseño corresponden a tarjetas públicas BMI y reporte LifeCo; conservar identidad ACOS.
 
## Dependencias antes de activar nuevos ramos
- Confirmar matriz producto × aseguradora y distinguir catálogo de referencia de oferta comercial real.
- Definir identificadores de ramo y variantes: daños propios corresponde provisionalmente a AUTO, incendio a FIRE, transporte a CARGO, equipo contratista a EQUIPMENT_TREC; fianzas necesita identificador formal. No inferir requisitos de HOME, CONTRACTOR ni otros sin validación.
- Modelar expediente natural/jurídico y representante legal, datos estructurados de riesgo, beneficiarios y cesiones; limitar visibilidad de salud e ingresos.
- Adaptar Data Connect y el puente Firestore antes de permitir guardado; hoy las reglas y registerExternalPolicy restringen productKey a VEHICLE_MANDATORY. Mantener emisión SOA sin cambios. Diseñar archivos por ramo y sus permisos; no reciclar los tres slots vehiculares.
- Corregir listados, búsqueda, editor, historial, documentos, comisiones y reportes para presentar ramo real. Pruebas de acceso por rol, escritura y lectura, archivos, auditoría, edición y recuperación.
- La selección interna permite provisionalmente las cinco aseguradoras para todos los ramos, incluido Fianzas. Los formularios no SOA usan los requisitos recibidos (o temas orientativos del catálogo si faltan requisitos oficiales) y son de revisión en memoria, sin persistencia, carga documental ni emisión. No usar datos reales. La UI no modifica reglas ni base de datos ni habilita escrituras de otros ramos.
 
## Diseño de producción
Indicadores calculados de registros reales, no cifras de la imagen LifeCo. Tarjetas blancas, borde de acento, gráficos de producción por asesor/ramo/compañía, tabla de casos y filtros de fechas. Mantener monedas separadas y distinguir prima anual, estado y comisión.
