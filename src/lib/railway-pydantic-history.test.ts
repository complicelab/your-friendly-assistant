import { describe, expect, it } from 'vitest';
import { hasVerifiableInboundMessage, reconciliationPreview } from './railway-conversation-reconcile';

const request=(parts:unknown[])=>({kind:'request',parts});
const response=(parts:unknown[])=>({kind:'response',parts});
const prompt={part_kind:'user-prompt',content:'Mensaje de prueba'};
const history=(...items:unknown[])=>JSON.stringify(items);

describe('Pydantic AI historical reconciliation',()=>{
 it('recognizes non-empty user prompts and preserves legacy formats',()=>{
  expect(hasVerifiableInboundMessage(history(request([prompt])))).toBe(true);
  expect(hasVerifiableInboundMessage(history({role:'user',content:'Hola'}))).toBe(true);
  expect(hasVerifiableInboundMessage(JSON.stringify(history(request([prompt]))))).toBe(true);
 });
 it('rejects responses, tool operations, thinking, retries and empty prompts',()=>{
  for(const part_kind of ['text','thinking','tool-call','tool-return','retry-prompt','system-prompt']){
   expect(hasVerifiableInboundMessage(history(request([{part_kind,content:'Not inbound'}])))).toBe(false);
  }
  expect(hasVerifiableInboundMessage(history(response([prompt])))).toBe(false);
  expect(hasVerifiableInboundMessage(history(request([{...prompt,content:'  '}])))).toBe(false);
  expect(hasVerifiableInboundMessage(history(request([{...prompt,content:null}])))).toBe(false);
  expect(hasVerifiableInboundMessage(history(request([{...prompt,content:[]}])))).toBe(false);
  expect(hasVerifiableInboundMessage(history({kind:'request',parts:{...prompt}}))).toBe(false);
 });
 it('preserves size, depth and array bounds',()=>{
  expect(hasVerifiableInboundMessage(history(request([{...prompt,content:'x'.repeat(262144)}])))).toBe(false);
  expect(hasVerifiableInboundMessage(history(request([...Array(500).fill(null),prompt])))).toBe(false);
  expect(hasVerifiableInboundMessage(null)).toBe(false);
  expect(hasVerifiableInboundMessage('{')).toBe(false);
 });
 it('classifies missing contacts without duplicating matches or accepting groups',()=>{
  const row=(wa_id:string,history_json:string)=>({wa_id,history_json,updated_at:null});
  const h=history(request([prompt]));
  const result=reconciliationPreview([row('573000000001',h),row('573000000002',h),row('573000000002@s.whatsapp.net',h),row('123@g.us',h),row('573000000003',history(response([{part_kind:'text',content:'Hola'}])))],[{id:'existing',whatsapp:'+57 300 000 0001'}]);
  expect(result.counts).toMatchObject({alreadyInCrm:1,readyToImport:1,needsReview:1,duplicatePhones:1,invalidOrSystem:1});
  expect(result.toImport.map(x=>x.phone)).toEqual(['573000000002']);
 });
});
