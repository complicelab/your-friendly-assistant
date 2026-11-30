import {createFileRoute} from '@tanstack/react-router';

/** Protected server route. No Railway SQL or secrets in browser bundles. */
export const Route=createFileRoute('/api/railway/reconcile')({
 server:{handlers:{
  POST:async({request})=>{
   try{
    const {requireCalendarAdmin}=await import('@/lib/calendar-connection.server');
    await requireCalendarAdmin(request);
    if(Number(request.headers.get('content-length')||'0')>1024)
      return Response.json({ok:false,error:'Solicitud demasiado grande.'},{status:413});
    const body=await request.json() as {action?:string};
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
    const status=denied?401:code==='CONFIG_MISSING'||code==='DRIVER_UNAVAILABLE'?503:
      code.startsWith('CONFIG_')?400:502;
    const isTls=code==='RAILWAY_CERT_UNTRUSTED'||code==='RAILWAY_CERT_HOSTNAME'||code==='RAILWAY_NETWORK';
    let caFingerprint:string|null=null;
    let tlsCode:string|null=null;
    if(isTls&&error instanceof Error){
      const {getRailwayCaFingerprint}=await import('@/lib/railway-conversation-reconcile.server');
      caFingerprint=getRailwayCaFingerprint();
      if('tlsCode' in error&&typeof error.tlsCode==='string')tlsCode=error.tlsCode;
    }
    return Response.json({ok:false,error:errorText,code:denied?'AUTH':code,
      ...(isTls?{caFingerprint,tlsCode}:{}),
    },{status,headers:{'Cache-Control':'no-store'}});
   }
  },
 }}
});
