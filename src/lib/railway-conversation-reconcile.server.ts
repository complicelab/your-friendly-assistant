/**
 * Private read-only reconciliation preview and explicit one-time backfill.
 * Does not touch Railway's agent, conversation history, responses or schedules.
 * Railway connection must use a dedicated SELECT-only Postgres account.
 */
import type {RailwayConversationSnapshot} from '@/lib/railway-conversation-reconcile';
import {X509Certificate} from 'node:crypto';
import {reconciliationPreview} from '@/lib/railway-conversation-reconcile';
import type {SupabaseClient} from '@supabase/supabase-js';
import {supabaseAdmin} from '@/integrations/supabase/client.server';

type ReconcileErrorCode=
 'CONFIG_MISSING'|'CONFIG_INVALID'|'CONFIG_USER'|'TLS_CA_MISSING'|'TLS_CA_INVALID'|'DRIVER_UNAVAILABLE'|
 'RAILWAY_NETWORK'|'RAILWAY_CERT_UNTRUSTED'|'RAILWAY_CERT_HOSTNAME'|'RAILWAY_AUTH'|'RAILWAY_PERMISSION'|'RAILWAY_SCHEMA'|
 'RAILWAY_QUERY'|'CRM_ACCESS'|'CRM_VOLUME';

export class ReconcileError extends Error {
 constructor(public readonly code:ReconcileErrorCode,message:string,
  public readonly tlsCode:string|null=null){
  super(message);this.name='ReconcileError';
 }
}
/** Public certificate fingerprint is safe to show to the authenticated admin.
 * Never return the CA PEM, password, full connection URL or conversation text. */
export function getRailwayCaFingerprint():string|null {
 const encoded=String(process.env['RAILWAY_POSTGRES_CA_BASE64']||'').trim();
 if(!encoded||encoded.length>16000)return null;
 try{
  const ca=Buffer.from(encoded,'base64').toString('utf8');
  return new X509Certificate(ca).fingerprint256;
 }catch{return null;}
}
function tlsCodes(error:unknown):string[] {
 const codes:string[]=[];
 const visited=new Set<unknown>();
 let value=error;
 for(let i=0;i<4;i++){
  if(!value||typeof value!=='object'||visited.has(value))break;
  visited.add(value);
  const obj=value as {code?:unknown;cause?:unknown};
  if(typeof obj.code==='string')codes.push(obj.code);
  value=obj.cause;
 }
 return codes;
}
function classifyRailwayError(error:unknown):ReconcileError {
 if(error instanceof ReconcileError)return error;
 const source=error as {code?:unknown;message?:unknown};
 const code=String(source?.code||'');
 const msg=String(source?.message||'').toLowerCase();
 const codes=tlsCodes(error);
 // Only return allowlisted error codes; never expose raw server messages,
 // SQL, connection parameters or authenticated client data.
 const hostnameCode=codes.find(x=>x==='ERR_TLS_CERT_ALTNAME_INVALID');
 if(hostnameCode)
  return new ReconcileError('RAILWAY_CERT_HOSTNAME',
   'El certificado de Railway tiene un nombre de servidor distinto al esperado por la conexión segura.',
   hostnameCode);
 const trustCodes=['UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_GET_ISSUER_CERT','SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT','CERT_HAS_EXPIRED','CERT_NOT_YET_VALID'];
 const trustCode=codes.find(x=>trustCodes.includes(x));
 if(trustCode||/certificate verify failed|self.signed certificate|unknown ca/i.test(msg))
  return new ReconcileError('RAILWAY_CERT_UNTRUSTED',
   'El certificado TLS del servidor no se puede validar con la CA configurada. Compara las huellas SHA-256 del CA en Railway y Lovable.',
   trustCode||null);
 if(['28P01','28000'].includes(code)||/password authentication failed|authentication failed/.test(msg))
  return new ReconcileError('RAILWAY_AUTH','Railway rechazó las credenciales de crm_lectura. Revisa la contraseña del secreto en Lovable.');
 if(code==='42501'||/permission denied/.test(msg))
  return new ReconcileError('RAILWAY_PERMISSION','crm_lectura no tiene permiso SELECT sobre conversations. Comprueba sus permisos.');
 if(['42P01','42703','3F000'].includes(code))
  return new ReconcileError('RAILWAY_SCHEMA','La consulta no coincide con la tabla conversations de Railway; revisar el esquema.');
 if(['ECONNREFUSED','ETIMEDOUT','ENOTFOUND','EHOSTUNREACH','ECONNRESET'].includes(code)||
    /connection terminated|connect timeout|timeout|certificate|ssl/.test(msg))
  return new ReconcileError('RAILWAY_NETWORK','No se pudo establecer conexión segura con el TCP Proxy de Railway. Revisa host, puerto, TLS y acceso externo.');
 return new ReconcileError('RAILWAY_QUERY','Railway recibió la solicitud, pero no se pudo completar la consulta. Verifica los registros del servidor.');
}

const MAX_RAILWAY_CONVERSATIONS=5000;
const PAGE_SIZE=1000;
const MAX_CRM_CONTACTS=20000;
type CrmPhone={id:string;whatsapp:string|null};
type Action='preview'|'import';

async function loadCrmPhones():Promise<CrmPhone[]>{
 const all:CrmPhone[]=[];
 const db=supabaseAdmin as unknown as SupabaseClient;
 for(let offset=0;offset<MAX_CRM_CONTACTS;offset+=PAGE_SIZE){
  const {data,error}=await db.from('crm_contacts').select('id,whatsapp')
   .order('created_at',{ascending:false})
   .range(offset,offset+PAGE_SIZE-1);
  if(error)throw new ReconcileError('CRM_ACCESS','No se pudieron consultar contactos en Lovable Cloud. Revisa permisos del servicio y el esquema crm_contacts.');
  all.push(...data||[]);
  if(!data||data.length<PAGE_SIZE)return all;
 }
 throw new ReconcileError('CRM_VOLUME','El CRM supera el límite seguro de registros de esta comparación. No se importó ninguno.');
}
async function loadRailwayConversations():Promise<RailwayConversationSnapshot[]>{
 const connection=String(process.env['RAILWAY_READONLY_DATABASE_URL']||'').trim();
 if(!connection)throw new ReconcileError('CONFIG_MISSING','No aparece RAILWAY_READONLY_DATABASE_URL en el servidor Lovable Cloud. Comprueba que el secreto esté guardado para el backend y vuelve a publicar.');
 let url:URL;
 try{url=new URL(connection);}catch{throw new ReconcileError('CONFIG_INVALID','La URL de lectura de Railway no es válida. Revisa la codificación de la contraseña.');}
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.username||
    !url.password||!url.hostname)throw new ReconcileError('CONFIG_INVALID','La dirección debe ser PostgreSQL con host, usuario, contraseña y puerto.');
 if(decodeURIComponent(url.username)!=='crm_lectura')
  throw new ReconcileError('CONFIG_USER','Utiliza únicamente el usuario crm_lectura. No emplees DATABASE_PUBLIC_URL del administrador.');
 if(!/^[-a-z0-9]+\.proxy\.rlwy\.net$/i.test(url.hostname)||
    !url.port||url.pathname!=='/railway')
  throw new ReconcileError('CONFIG_INVALID','El host o la base no corresponden al proxy público PostgreSQL de Railway.');
 // Railway's postgres-ssl image issues its own private CA, so Node does not
 // trust it by default. Verify against the exact CA for this Railway service.
 // Never disable rejectUnauthorized: that would allow interception of the
 // dedicated read-only credential and the customer conversation history.
 const encodedCa=String(process.env['RAILWAY_POSTGRES_CA_BASE64']||'').trim();
 if(!encodedCa)throw new ReconcileError('TLS_CA_MISSING','Falta el certificado público CA de PostgreSQL en Lovable Cloud (RAILWAY_POSTGRES_CA_BASE64).');
 if(encodedCa.length>16000||!/^[a-zA-Z0-9+/]+={0,2}$/.test(encodedCa))
  throw new ReconcileError('TLS_CA_INVALID','El certificado CA de Railway tiene un formato inválido. Vuelve a copiar el archivo root.crt codificado en Base64.');
 let ca='';
 try{ca=Buffer.from(encodedCa,'base64').toString('utf8');}
 catch{throw new ReconcileError('TLS_CA_INVALID','No se pudo decodificar el certificado CA público de Railway.');}
 if(!ca.includes('-----BEGIN CERTIFICATE-----')||
    !ca.includes('-----END CERTIFICATE-----'))
  throw new ReconcileError('TLS_CA_INVALID','El valor de Railway CA no contiene un certificado PEM válido.');
 try{
  const cert=new X509Certificate(ca);
  if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)<Date.now())
   throw Error('outdated');
 }catch{
  throw new ReconcileError('TLS_CA_INVALID','El CA guardado en Lovable no es un certificado X.509 válido y vigente.');
 }
 let postgres:typeof import('postgres').default;
 try{({default:postgres}=await import('postgres'));}
 catch{throw new ReconcileError('DRIVER_UNAVAILABLE','El servidor no tiene disponible el controlador PostgreSQL. Es necesario desplegar la dependencia de producción.');}
 // The template's server certificate is issued for DNS:localhost (and may
 // include a private Railway hostname), not the public TCP proxy hostname.
 // Because TCP Proxy routes to this exact database, certificate validation
 // uses the trusted service-specific CA and its advertised DNS:localhost.
 // Remove the URL-level mode to avoid overriding the explicit TLS options.
 const verifiedUrl=new URL(connection);
 verifiedUrl.searchParams.delete('sslmode');
 const sql=postgres(verifiedUrl.toString(),{max:1,prepare:false,connect_timeout:8,
  idle_timeout:5,ssl:{ca,servername:'localhost',rejectUnauthorized:true},
  onnotice:()=>{}});
 try{
  // Histories stay entirely server-side; only a role/direction signal is used.
  // Neither chat text nor phone numbers are sent to the browser or logs.
  const rows=await sql.unsafe(
    'select wa_id,updated_at,case when octet_length(history_json)<=262144 then history_json else null end as history_json from public.conversations order by updated_at desc nulls last limit $1',
    [MAX_RAILWAY_CONVERSATIONS+1]
  ) as RailwayConversationSnapshot[];
  if(rows.length>MAX_RAILWAY_CONVERSATIONS)
   throw new ReconcileError('CRM_VOLUME','Railway supera el límite seguro de comparación y no se importó ningún contacto.');
  return rows.map(row=>({
   wa_id:String(row.wa_id||''),
   updated_at:row.updated_at?String(row.updated_at):null,
   history_json:typeof row.history_json==='string'?row.history_json:null,
  }));
 }catch(error){
  throw classifyRailwayError(error);
 }finally{
  // A cleanup failure must not conceal the original diagnosis.
  try{await sql.end({timeout:3});}catch{ /* connection may already have ended */ }
 }
}
export async function reconcileRailwayContacts(action:Action){
 const [rows,crm]=await Promise.all([loadRailwayConversations(),loadCrmPhones()]);
 const {counts,toImport}=reconciliationPreview(rows,crm);
 if(action==='preview')return {counts,imported:0,errors:0,mode:'preview'};
 const db=supabaseAdmin as unknown as SupabaseClient;
 let imported=0,errors=0;
 // The existing RPC serializes contact creation by phone and never invents
 // meetings, RSVP confirmations, calendar links or marketing consent.
 for(const candidate of toImport){
  const timestamp=candidate.lastSeenAt&&Number.isFinite(Date.parse(candidate.lastSeenAt))
   ?new Date(candidate.lastSeenAt).toISOString():new Date().toISOString();
  const {error}=await db.rpc('crm_receive_whatsapp_event',{
   p_event_type:'lead_creado',p_wa_id:candidate.phone,
   p_timestamp:timestamp,p_payload:{origen:'railway_historical_reconciliation'},
  });
  if(error)errors++;
  else imported++;
 }
 return {counts,imported,errors,mode:'import'};
}
