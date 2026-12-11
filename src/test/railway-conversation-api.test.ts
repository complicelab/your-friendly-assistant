import {describe,it,expect,vi,beforeEach} from 'vitest';

const rpc=vi.fn();
const crmContacts:{id:string;whatsapp:string|null}[]=[];
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{
 from:()=>({select:()=>({order:()=>({range:async()=>({data:[...crmContacts],error:null})})})}),
 rpc:(...args:unknown[])=>{rpc(...args);const phone=(args[1] as {p_wa_id:string}).p_wa_id;
  crmContacts.push({id:phone,whatsapp:phone});return Promise.resolve({error:null});},
}}));
const {loadRailwayConversations,reconcileRailwayContacts,ReconcileError}=
 await import('@/lib/railway-conversation-reconcile.server');

const inbound=JSON.stringify([{role:'user',content:'Hola'}]);
const item=(wa:string,history:string|null=inbound)=>({wa_id:wa,updated_at:'2026-11-30T10:00:00Z',history_json:history});
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
const pages=(...list:unknown[])=>{let i=0;const calls:{url:string;init:RequestInit}[]=[];
 const f=(async(url:string,init:RequestInit)=>{calls.push({url,init});return json(list[i++]);}) as unknown as typeof fetch;
 return {f,calls};};
const code=async(p:Promise<unknown>)=>{try{await p;return 'OK';}catch(e){return e instanceof ReconcileError?e.code:'OTHER';}};

beforeEach(()=>{process.env['RAILWAY_CRM_API_TOKEN']='test-token';delete process.env['RAILWAY_CRM_API_URL'];
 crmContacts.length=0;rpc.mockClear();});

describe('Railway HTTPS conversation API',()=>{
 it('follows cursors with pages of 200 and sends the bearer token',async()=>{
  const {f,calls}=pages({items:[item('573001110001')],next_cursor:'c1'},{items:[item('573001110002')],next_cursor:null});
  const rows=await loadRailwayConversations(f);
  expect(rows.map(r=>r.wa_id)).toEqual(['573001110001','573001110002']);
  expect(calls).toHaveLength(2);
  expect(new URL(calls[0]!.url).searchParams.get('limit')).toBe('200');
  expect(new URL(calls[1]!.url).searchParams.get('cursor')).toBe('c1');
  expect((calls[0]!.init.headers as Record<string,string>)['Authorization']).toBe('Bearer test-token');
  expect(calls[0]!.url.startsWith('https://')).toBe(true);
 });
 it('stops above 5000 conversations',async()=>{
  const full={items:Array.from({length:200},(_,i)=>item(String(573000000000+i))),next_cursor:'x'};
  let n=0;const f=(async()=>json({...full,next_cursor:'c'+n++})) as unknown as typeof fetch;
  expect(await code(loadRailwayConversations(f))).toBe('CRM_VOLUME');
 });
 it('maps 401/403 to RAILWAY_API_AUTH and 5xx/network to RAILWAY_API_UNAVAILABLE',async()=>{
  expect(await code(loadRailwayConversations((async()=>json({},401)) as unknown as typeof fetch))).toBe('RAILWAY_API_AUTH');
  expect(await code(loadRailwayConversations((async()=>json({},403)) as unknown as typeof fetch))).toBe('RAILWAY_API_AUTH');
  expect(await code(loadRailwayConversations((async()=>json({},502)) as unknown as typeof fetch))).toBe('RAILWAY_API_UNAVAILABLE');
  expect(await code(loadRailwayConversations((async()=>{throw new Error('timeout');}) as unknown as typeof fetch))).toBe('RAILWAY_API_UNAVAILABLE');
 });
 it('rejects invalid responses with RAILWAY_API_CONTRACT',async()=>{
  expect(await code(loadRailwayConversations(pages({items:[{wa_id:1}]}).f))).toBe('RAILWAY_API_CONTRACT');
  expect(await code(loadRailwayConversations(pages({rows:[]}).f))).toBe('RAILWAY_API_CONTRACT');
  expect(await code(loadRailwayConversations((async()=>new Response('<html>',{status:200})) as unknown as typeof fetch))).toBe('RAILWAY_API_CONTRACT');
  expect(await code(loadRailwayConversations(pages({items:[],next_cursor:'a'},{items:[],next_cursor:'a'}).f))).toBe('RAILWAY_API_CONTRACT');
 });
 it('requires the token and HTTPS',async()=>{
  delete process.env['RAILWAY_CRM_API_TOKEN'];
  expect(await code(loadRailwayConversations(pages({items:[]}).f))).toBe('CONFIG_MISSING');
  process.env['RAILWAY_CRM_API_TOKEN']='t';process.env['RAILWAY_CRM_API_URL']='http://example.com/x';
  expect(await code(loadRailwayConversations(pages({items:[]}).f))).toBe('CONFIG_INVALID');
 });
 it('preview writes nothing and repeated import creates no duplicates',async()=>{
  const body={items:[item('573001110001'),item('+57 300 111 0001'),item('573001110002')],next_cursor:null};
  const f=(async()=>json(body)) as unknown as typeof fetch;
  const preview=await reconcileRailwayContacts('preview',f);
  expect(preview.counts.readyToImport).toBe(2);
  expect(rpc).not.toHaveBeenCalled();
  const first=await reconcileRailwayContacts('import',f);
  expect(first.imported).toBe(2);
  const second=await reconcileRailwayContacts('import',f);
  expect(second.imported).toBe(0);
  expect(second.counts.alreadyInCrm).toBe(2);
  expect(rpc).toHaveBeenCalledTimes(2);
 });
});
