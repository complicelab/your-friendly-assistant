# Conciliación real Railway → CRM Cómplice Lab (sin modificar el agente)

## Diagnóstico
En /admin > Oportunidades, «Total» era número de contactos de Lovable Cloud,
NO cantidad de conversaciones de Railway. La vista mostraba 41 contactos.
Railway Postgres reportó como ESTIMACIÓN 109 filas `conversations` y 937
filas `message_logs`. La tabla `conversations` tiene `wa_id` como
clave primaria. Los 109 no prueban que falten exactamente 68 clientes: se
deben comparar los teléfonos únicos y filtrar conversaciones no elegibles.

El CRM solo crea contactos al recibir determinados eventos de WhatsApp;
no había importador histórico de `conversations`. Una respuesta automática
en Railway NO garantiza que el lead se registró en CRM.

## Qué implementa el nuevo módulo
- Configuración → Comparar registros: consulta por lectura SQL a Railway,
  y compara los teléfonos normalizados contra TODOS los contactos actuales
  (incluidos manuales/web). No crea contactos durante la vista previa.
- Detecta IDs inválidos, grupos/broadcast, teléfonos repetidos, clientes
  ya registrados y conversaciones sin indicios estructurados de mensajes
  entrantes. No inventa resultados de intención a partir de frases sin contexto.
- El administrador confirma expresamente la importación de candidatos con
  `role=user`, `direction=inbound` o `from_me=false`, tras comprobarlos.
- Usa la RPC existente `crm_receive_whatsapp_event`, con bloqueo por número,
  para crear contactos `nuevo` sin nombre inventado, sin conceder consentimiento
  de marketing, sin agendar citas ni confirmar asistencia.
- No lee `message_logs`: son registros individuales, con número resumido
  mediante `wa_id_hash`; la conciliación usa `conversations` (wa_id).
- No comparte texto de chats, números ni contraseñas con el navegador o logs.

## Conexión (fase 2: API HTTPS)
Lovable ya no abre conexiones TCP a PostgreSQL. El servidor llama a
`GET /internal/crm/conversations` del servicio `agente-whatsapp-complicelab`
(o a `RAILWAY_CRM_API_URL` si se define), con `Authorization: Bearer` usando
`RAILWAY_CRM_API_TOKEN` (mismo valor que `CRM_READ_API_TOKEN` en Railway).
Respuesta esperada: `{items:[{wa_id,updated_at,history_json}], next_cursor}`,
páginas de 200 y tope global de 5.000. Errores: `RAILWAY_API_AUTH` (401/403),
`RAILWAY_API_UNAVAILABLE` (5xx, 429, red o timeout de 10 s),
`RAILWAY_API_CONTRACT` (formato inválido o cursor repetido).
`RAILWAY_READONLY_DATABASE_URL` y `RAILWAY_POSTGRES_CA_BASE64` siguen guardados
pero ya no se usan; se eliminarán solo con autorización.

## Límites
Este módulo no convierte automáticamente chats en «Interesados» o
«Abandonados»: eso requiere evidencia comercial explícita. No interviene en
el Worker o en las respuestas del agente. No modifica Google Calendar ni la
Agenda y no inventa citas a partir de `cita_confirmada`.

La importación histórica guarda `created_at` del contacto el día de
la importación (la tabla de origen solo ofrece último `updated_at`).
Por tanto, las tasas por período de captación NO deben considerarse
cohortes históricas exactas de conversaciones antiguas sin un
`first_message_at` fiable. Para métricas históricas robustas,
añadir captura verificable de primera conversación en una fase posterior.

## Seguridad
- Solo administrador autenticado `complicelab@gmail.com` mediante JWT.
- Importación solo bajo acción explícita; vista previa nunca modifica.
- Lectura por HTTPS autenticado con TLS verificado, límite seguro, sin materializar secretos ni texto.
- Las credenciales de Railway y Lovable no se trasladan al frontend.
- La respuesta HTTP solo contiene cifras agregadas, sin WhatsApp.
