import {useEffect,useRef,useState} from 'react';
import type {ConversationTurn} from '@/lib/railway-conversation-history';
import './contact-conversation.css';

type Result={found:boolean;turns:ConversationTurn[];updatedAt:string|null};
export function ContactConversation({contactId,accessToken}:{contactId:string;accessToken:string}){
 const [result,setResult]=useState<Result|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 async function load(){
  pending.current?.abort();
  const controller=new AbortController();pending.current=controller;
  setBusy(true);setError('');setResult(null);
  try{
   const response=await fetch('/api/railway/reconcile',{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({action:'history',contactId}),cache:'no-store',signal:controller.signal});
   const data=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok||!data.ok)throw new Error(data.error||'No se pudo consultar la conversación.');
   setResult(data);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'No se pudo consultar la conversación.');}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const format=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'}).format(new Date(value)):'';
 return <section className="crm-section crm-conversation">
  <div className="crm-section-title"><div><h3>Conversación con WhatsApp IA</h3><p>Consulta el historial disponible antes de contactar al prospecto.</p></div>
   <button type="button" className="crm-secondary" disabled={busy||!accessToken} onClick={()=>void load()}>{busy?'Consultando…':result?'Actualizar':'Ver conversación'}</button></div>
  <p className="crm-muted">Historial conservado por el agente; puede estar recortado. Las respuestas generadas no prueban su entrega ni incluyen necesariamente intervenciones del equipo.</p>
  {error&&<p role="alert" className="crm-muted">{error}</p>}
  {result&&!result.turns.length&&<p role="status" className="crm-muted">{result.found?'No hay mensajes legibles disponibles.':'No se encontró una conversación asociada a este contacto.'}</p>}
  {result&&result.turns.length>0&&<><p className="crm-muted">{result.turns.length} entradas disponibles · {format(result.updatedAt)||'Fecha no disponible'} · Hora Colombia</p>
   <ol className="crm-conversation-list" aria-label="Historial disponible">{result.turns.map((turn,index)=><li key={index} className={'crm-conversation-turn '+(turn.speaker==='agente'?'is-agent':'is-customer')}><div><b>{turn.speaker==='agente'?'Agente IA · texto generado':'Prospecto'}</b>{turn.timestamp&&<small>{format(turn.timestamp)}</small>}</div><p>{turn.text}</p></li>)}</ol></>}
 </section>;
}
