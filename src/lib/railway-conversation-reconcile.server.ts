/**
 * Private read-only reconciliation preview and explicit one-time backfill.
 * Reads Railway conversations through the agent backend's authenticated HTTPS
 * read API (it queries PostgreSQL over Railway's private network). No direct
 * TCP connection to PostgreSQL is opened from Lovable.
 */
import {z} from 'zod';
import {extractConversationTurns} from '@/lib/railway-conversation-history';
import type {RailwayConversationSnapshot} from '@/lib/railway-conversation-reconcile';
import {reconciliationPreview,normalizeRailwayWhatsappId} from '@/lib/railway-conversation-reconcile';
import type {SupabaseClient} from '@supabase/supabase-js';
import {supabaseAdmin} from '@/integrations/supabase/client.server';

type ReconcileErrorCode='CONFIG_MISSING'|'CONFIG_INVALID'|'RAILWAY_API_AUTH'|
 'RAILWAY_API_UNAVAILABLE'|'RAILWAY_API_CONTRACT'|'CRM_ACCESS'|'CRM_VOLUME';

export class ReconcileError extends Error {
 constructor(public readonly code:ReconcileErrorCode,message:string){
  super(message);this.name='ReconcileError';
 }
}

export const DEFAULT_RAILWAY_CRM_API_URL=
 'https://agente-whatsapp-complicelab-production.up.railway.app/internal/crm/conversations';
export const RAILWAY_PAGE_SIZE=200;
export const MAX_RAILWAY_CONVERSATIONS=5000;
const REQUEST_TIMEOUT_MS=10000;
const MAX_PAGES=Math.ceil(MAX_RAILWAY_CONVERSATIONS/RAILWAY_PAGE_SIZE)+1;

const itemSchema=z.object({
 wa_id:z.string(),
 updated_at:z.string().nullable(),
 history_json:z.string().nullable(),
});
const pageSchema=z.object({
 items:z.array(itemSchema).max(RAILWAY_PAGE_SIZE),
 next_cursor:z.string().min(1).max(2048).nullable().optional(),
});

const unavailable=()=>new ReconcileError('RAILWAY_API_UNAVAILABLE',
 'La API de conversaciones de Railway no respondió correctamente. Revisa que el servicio del agente esté activo e inténtalo de nuevo.');
const contract=()=>new ReconcileError('RAILWAY_API_CONTRACT',
 'La API de Railway respondió con un formato inesperado. No se compararon ni importaron registros.');

function apiConfig(){
 const token=String(process.env['RAILWAY_CRM_API_TOKEN']||'').trim();
 if(!token)throw new ReconcileError('CONFIG_MISSING',
  'Falta el secreto RAILWAY_CRM_API_TOKEN en el servidor de Lovable Cloud.');
 const raw=String(process.env['RAILWAY_CRM_API_URL']||'').trim()||DEFAULT_RAILWAY_CRM_API_URL;
 let url:URL;
 try{url=new URL(raw);}catch{throw new ReconcileError('CONFIG_INVALID','La dirección de la API de Railway no es válida.');}
 if(url.protocol!=='https:'||url.username||url.password)
  throw new ReconcileError('CONFIG_INVALID','La API de Railway debe usar HTTPS y no puede incluir credenciales en la dirección.');
 return {token,url};
}

/** Server-only paginated HTTPS read. The token is never logged or returned. */
export async function loadRailwayConversations(
 fetcher:typeof fetch=fetch,
):Promise<RailwayConversationSnapshot[]>{
 const {token,url}=apiConfig();
 const rows:RailwayConversationSnapshot[]=[];
 const seenCursors=new Set<string>();
 let cursor:string|null=null;
 for(let page=0;page<MAX_PAGES;page++){
  const pageUrl=new URL(url);
  pageUrl.searchParams.set('limit',String(RAILWAY_PAGE_SIZE));
  if(cursor)pageUrl.searchParams.set('cursor',cursor);
  let response:Response;
  try{
   response=await fetcher(pageUrl.toString(),{method:'GET',redirect:'error',
    headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},
    signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
  }catch{throw unavailable();}
  if(response.status===401||response.status===403)
   throw new ReconcileError('RAILWAY_API_AUTH',
    'Railway rechazó el token. Comprueba que RAILWAY_CRM_API_TOKEN en Lovable coincida con CRM_READ_API_TOKEN en Railway.');
  if(!response.ok)throw response.status>=500||response.status===429?unavailable():contract();
  let body:unknown;
  try{body=await response.json();}catch{throw contract();}
  const parsed=pageSchema.safeParse(body);
  if(!parsed.success)throw contract();
  rows.push(...parsed.data.items);
  if(rows.length>MAX_RAILWAY_CONVERSATIONS)
   throw new ReconcileError('CRM_VOLUME','Railway supera el límite seguro de 5.000 conversaciones y no se importó ningún contacto.');
  const next=parsed.data.next_cursor??null;
  if(!next)return rows;
  if(seenCursors.has(next))throw contract();
  seenCursors.add(next);cursor=next;
 }
 throw contract();
}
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
export async function reconcileRailwayContacts(action:Action,fetcher:typeof fetch=fetch){
 const [rows,crm]=await Promise.all([loadRailwayConversations(fetcher),loadCrmPhones()]);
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

/** Called only after administrator authorization; lookup is tied to a CRM contact ID. */
export async function loadContactConversation(contactId:string){
 const db=supabaseAdmin as unknown as SupabaseClient;
 const {data,error}=await db.from('crm_contacts').select('whatsapp').eq('id',contactId).maybeSingle();
 if(error)throw new ReconcileError('CRM_ACCESS','No se pudo consultar el contacto.');
 const phone=normalizeRailwayWhatsappId(data?.whatsapp||'');
 if(!phone)return {found:false,turns:[],updatedAt:null};
 const rows=(await loadRailwayConversations()).filter(row=>normalizeRailwayWhatsappId(row.wa_id)===phone);
 if(rows.length>1)throw new ReconcileError('RAILWAY_API_CONTRACT','Hay varias conversaciones para este número. Requiere revisión.');
 const row=rows[0];
 return {found:!!row,turns:row?extractConversationTurns(row.history_json):[],updatedAt:row?.updated_at??null};
}
