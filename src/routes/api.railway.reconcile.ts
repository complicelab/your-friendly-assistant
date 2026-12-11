import {createFileRoute} from '@tanstack/react-router';

/** Protected server route. No Railway token or secrets in browser bundles. */
export const Route=createFileRoute('/api/railway/reconcile')({
 server:{handlers:{
  POST:async({request})=>{
   try{
    const {requireCalendarAdmin}=await import('@/lib/calendar-connection.server');
    await requireCalendarAdmin(request);
    if(Number(request.headers.get('content-length')||'0')>1024)
      return Response.json({ok:false,error:'Solicitud demasiado grande.'},{status:413});
    const body=await request.json() as {action?:string;contactId?:string};
    if(body.action==='history'){
      if(typeof body.contactId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.contactId))
        return Response.json({ok:false,error:'Contacto inválido.'},{status:400});
      const {loadContactConversation}=await import('@/lib/railway-conversation-reconcile.server');
      return Response.json({ok:true,...await loadContactConversation(body.contactId)},{headers:{'Cache-Control':'no-store'}});
    }
    if(body.action!=='preview'&&body.action!=='import')
      return Response.json({ok:false,error:'Acción no válida.'},{status:400});
    const {reconcileRailwayContacts}=await import('@/lib/railway-conversation-reconcile.server');
    const result=await reconcileRailwayContacts(body.action);
    return Response.json({ok:true,...result},{headers:{'Cache-Control':'no-store'}});
   }catch(error){
    const message=error instanceof Error?error.message:'No se pudo conciliar Railway.';
    const denied=message==='NO_AUTH';
    // The server classifies errors into short, human-safe messages: never
    // forward raw connection strings, SQL exception details or credentials.
    const code=error instanceof Error&&error.name==='ReconcileError'&&
      'code' in error && typeof error.code==='string'?error.code:'UNKNOWN';
    const safe=code!=='UNKNOWN';
    const errorText=denied?'Acceso denegado.':safe?message:
      'No se pudo completar la comparación. Los datos permanecen intactos. Si persiste, revisa los registros del servidor de Lovable.';
    const status=denied?401:code==='CONFIG_MISSING'||code==='RAILWAY_API_UNAVAILABLE'?503:
      code.startsWith('CONFIG_')?400:502;
    return Response.json({ok:false,error:errorText,code:denied?'AUTH':code},{status,headers:{'Cache-Control':'no-store'}});
   }
  },
 }}
});
