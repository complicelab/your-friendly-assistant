# Diagnóstico específico SSL del CRM – Railway PostgreSQL (30/11/2026)

## Evidencia
Una comparación desde la Vista previa de Lovable, 13:38 hora de Colombia, vuelve
a mostrar "No se pudo establecer conexión segura con el TCP Proxy".
Railway está online, el proxy sigue activo y sus registros confirman
`tlsv1 alert unknown ca` en el mismo período. La corrección inicial
`RAILWAY_POSTGRES_CA_BASE64` se fusionó y la secret existe, pero no hemos
comprobado que su **valor** corresponda a la CA vigente.

## Mejora de diagnóstico
La acción privada "Comparar registros" informa al administrador el error
TLS seguro que emitió Node.js y la huella SHA-256 **del certificado CA público
que está cargando el backend de Lovable**. La ruta está protegida por
`requireCalendarAdmin`; no muestra la conexión PostgreSQL, contraseña, PEM,
texto del chat, números de WhatsApp ni otros secretos.

Se distingue:
- `RAILWAY_CERT_UNTRUSTED`: CA equivocada, caducada o cadena no reconocida
- `RAILWAY_CERT_HOSTNAME`: nombre del servidor del certificado no coincide
- `RAILWAY_NETWORK`: proxy/TCP/SSL falló sin un código de confianza claro

Se conserva `rejectUnauthorized:true` y `servername:'localhost'`.

## Comparar certificado REAL con lo que lee Lovable
En Windows PowerShell, una sola línea de comando. NO revela secretos:

```powershell
railway.cmd ssh --project 1ad0c213-d736-45b0-a8c8-20174d2259cb --environment production --service Postgres -- openssl x509 -in /var/lib/postgresql/data/certs/root.crt -noout -fingerprint -sha256
```

Si el comando de una sola línea no acepta los argumentos de openssl,
primero abrir `railway.cmd ssh ... --service Postgres` y ejecutar
`openssl x509 -in /var/lib/postgresql/data/certs/root.crt -noout -fingerprint -sha256`
dentro del contenedor.

Comparar esta huella con la que aparece bajo "Diagnóstico seguro del
certificado Railway" en el CRM. Formato esperado:
`sha256 Fingerprint=AA:BB:CC:...`.

- Si no son iguales: el CA público pegado en `RAILWAY_POSTGRES_CA_BASE64`
  no corresponde a la base actual. Volver a extraer `root.crt` actual,
  jamás `root.key` o `server.key`, y guardar el certificado Base64 en
  **Secrets de Lovable** (no en el chat), actualizando la aplicación si se solicita.
- Si coinciden: conservar secretos y usar el **código TLS** mostrado en el
  CRM para corregir hostname/configuración. Evitar volver a pegar a ciegas.
- Si error de red y huella coinciden: consultar registros del servidor y proxy,
  no rotar credenciales sin motivo.

No se deben importar contactos hasta que esta prueba establezca una conexión
correcta y muestre conteos exactos de Railway.

## Google Calendar
La sincronización MANUAL de Google funciona en la captura. Sigue pendiente
`CRM_CALENDAR_CRON_SECRET` y prueba de ejecución programada con el
panel cerrado, tema independiente de TLS Postgres.
