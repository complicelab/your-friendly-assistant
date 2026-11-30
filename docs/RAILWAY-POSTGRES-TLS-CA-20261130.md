# Conexión TLS verificada: Railway PostgreSQL → CRM Lovable Cloud

## Diagnóstico confirmado (30 de noviembre de 2026)
La comparación del CRM recibió un error de conexión segura aproximadamente
a las 12:26 p. m. hora de Colombia. En el servicio PostgreSQL real,
los logs muestran a las 17:26:38 UTC el error
`could not accept SSL connection: tlsv1 alert unknown ca`.
El TCP proxy `tokaido.proxy.rlwy.net:47433` está ACTIVE,
Postgres está online, y la clave del usuario `crm_lectura`
ya fue creada con acceso SELECT sobre `public.conversations`.

Esto identifica **falta de confianza en la autoridad certificadora
(CA)** del certificado privado generado por la imagen
`ghcr.io/railwayapp-templates/postgres-ssl:18`.
No hace falta recrear el rol ni cambiar la contraseña.

## Seguridad del arreglo
El backend ahora usa `ssl:{ca,servername:'localhost',rejectUnauthorized:true}`
para verificar que el certificado de la instancia esté firmado por la CA pública
específica de ESTA base. No desactiva la validación TLS, no envía las claves
del agente ni lee/modifica los datos de clientes durante la configuración.

El certificado del template incluye el SAN `DNS:localhost` y la conexión
externa es un TCP Proxy hacia la instancia (no termina TLS). El backend confía
solo en la CA que el administrador extrae de su propia instancia Railway.
La cadena URL continúa siendo `RAILWAY_READONLY_DATABASE_URL`, con el usuario
exclusivo `crm_lectura` y `sslmode=require`.

## Paso único adicional: guardar CA pública en Lovable Cloud
Desde Windows PowerShell (tiene Railway CLI y SSH configurados):

```powershell
railway.cmd ssh --project 1ad0c213-d736-45b0-a8c8-20174d2259cb --environment production --service Postgres
```

Cuando aparezca `root@...:/#` (dentro del contenedor), ejecutar:

```bash
base64 -w 0 /var/lib/postgresql/data/certs/root.crt; printf '\n'
```

Copiar **solo la línea Base64** (no incluir el prompt, espacios ni el nombre
del comando) y guardarla en un NUEVO secreto del backend de Lovable Cloud:

`RAILWAY_POSTGRES_CA_BASE64` = salida Base64 de `root.crt`.

**Nunca copiar `root.key` ni `server.key`**, son claves privadas que deben
permanecer dentro de Railway. `root.crt` es público; no obstante, por higiene
operacional la versión codificada se guarda como secreto privado del servidor
y no como variable `VITE_*` ni en GitHub.

Este certificado no es la contraseña ni contiene los mensajes.
Si la imagen rota sus certificados, actualizar este valor en Lovable
y volver a verificar. No hay que añadir el secreto a Railway.

## Validación final
1. Publicar los cambios del CRM desde Lovable (sin cambiar nada en Railway).
2. Confirmar que el backend tenga los DOS secretos:
   `RAILWAY_READONLY_DATABASE_URL` y `RAILWAY_POSTGRES_CA_BASE64`.
3. En /admin → Configuración → «Comparar registros», comprobar conteos;
   nunca pulsar «Importar» antes de revisar y deduplicar el resultado.
4. Si continúa un error, la nueva respuesta clasifica específicamente
   ausencia de CA, CA inválida, falta de credenciales, TCP/TLS, permisos o SQL.
5. Verificar que en Railway no aparezcan nuevos `unknown ca` en el mismo
   instante del intento y, si ocurre, contrastar la CA extraída con el
   certificado actualmente servido.

## Google Calendar (asunto separado)
La captura de las 12:26 p. m. ya indica última sincronización MANUAL
30/11/2026 a las 12:25 p. m.; el problema de Google pendiente es activar
el job programado, que GitHub ha omitido porque falta
`CRM_CALENDAR_CRON_SECRET` en GitHub Actions. No desconectar Google ni
alterar la Agenda al corregir el TLS de Railway.
