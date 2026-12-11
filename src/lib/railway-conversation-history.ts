/** Retained model history is not a verified WhatsApp delivery log. */
export type ConversationTurn={speaker:'prospecto'|'agente';text:string;timestamp:string|null};
const object=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;
function inboundText(value:string):string{
 let text=value.trim();
 // Follow-up runs are synthetic prompts, never customer messages.
 if(/\[NOTA INTERNA: hace unas horas (?:esta persona dejó de responder|le enviaste el botón)/i.test(text))return '';
 // Only retain actual text following recognized, single-line contextual prefixes.
 while(text.startsWith('[NOTA INTERNA:')){
  const newline=text.indexOf('\n');
  if(newline<0)return '';
  const note=text.slice(0,newline);
  if(!note.endsWith(']')||!/^\[NOTA INTERNA: (?:sector detectado por palabras clave:|llegó por un anuncio de Meta —|datos que ya conoces de esta persona:)/.test(note))return '';
  text=text.slice(newline+1).trim();
 }
 if(text.includes('[NOTA INTERNA:'))return '';
 return text;
}
export function extractConversationTurns(history:string|null):ConversationTurn[]{
 if(!history||history.length>262144)return [];
 let parsed:unknown;
 try{parsed=JSON.parse(history);if(typeof parsed==='string'&&parsed.length<262144)parsed=JSON.parse(parsed);}catch{return [];}
 if(!Array.isArray(parsed))return [];
 const turns:ConversationTurn[]=[];
 for(const raw of parsed.slice(0,500)){
  const message=object(raw);
  if(!message||!Array.isArray(message['parts']))continue;
  const speaker=message['kind']==='request'?'prospecto':message['kind']==='response'?'agente':null;
  if(!speaker)continue;
  for(const rawPart of message['parts'].slice(0,500)){
   const part=object(rawPart);
   if(!part||typeof part['content']!=='string'||part['part_kind']!==(speaker==='prospecto'?'user-prompt':'text'))continue;
   const text=speaker==='prospecto'?inboundText(part['content']):part['content'].trim();
   if(!text||text==='NO_ENVIAR'||text.includes('[NOTA INTERNA:'))continue;
   const time=part['timestamp']??message['timestamp'];
   turns.push({speaker,text,timestamp:typeof time==='string'&&Number.isFinite(Date.parse(time))?new Date(time).toISOString():null});
   if(turns.length>=500)return turns;
  }
 }
 return turns;
}
