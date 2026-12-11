import { ContactConversation } from '@/components/crm/contact-conversation';
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CRM_ADMIN_EMAIL, isCrmAdministrator } from "@/lib/crm-access";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";
import { CrmAgenda } from "@/components/crm/agenda";
import { CrmBookingSettings } from "@/components/crm/booking-settings";
import { CalendarConnectionSettings } from "@/components/crm/calendar-connection-settings";
import { CrmClientsList } from "@/components/crm/clients-list";
import { CrmFunnelDashboard } from "@/components/crm/crm-funnel-dashboard";
import { CrmWhatsAppIntegrationDetails, useWhatsAppIntegrationStatus } from "@/components/crm/whatsapp-integration-details";
import { RailwayConversationReconciler } from "@/components/crm/railway-conversation-reconciler";
import { whatsAppReceiptLabel, formatWhatsAppTimestamp } from "@/lib/whatsapp-integration-status";
import { formatMeetingDate, meetingStatusLabel, nextUpcomingMeeting } from "@/lib/booking-model";
import { SERVICES, serviceCategory, serviceLabel } from "@/lib/crm-model";
import "@/components/crm/booking.css";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "CRM privado | Cómplice Lab" },
      { name: "description", content: "Acceso privado al CRM interno de Cómplice Lab." },
      { property: "og:title", content: "CRM privado | Cómplice Lab" },
      { property: "og:description", content: "Acceso privado al CRM interno de Cómplice Lab." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow,noarchive" },
    ],
  }),
  component: AdminCrmPage,
});

type Contact = Tables<"crm_contacts">;
type Activity = Tables<"crm_activities">;
type Task = Tables<"crm_tasks">;
type Meeting = Tables<"crm_meetings">;
type CrmView = "oportunidades"|"analitica"|"clientes"|"agenda"|"configuracion";

const ADMIN_EMAIL = CRM_ADMIN_EMAIL;
const STATUS = [
  ["nuevo", "Nuevo"],
  ["diagnostico_solicitado", "Diagnóstico solicitado"],
  ["requiere_atencion", "Requiere atención"],
  ["no_interesado", "No interesado"],
  ["no_contactar", "No contactar"],
  ["contactado", "Contactado"],
  ["calificado", "Calificado"],
  ["cita_agendada", "Cita agendada"],
  ["propuesta", "Propuesta"],
  ["seguimiento", "Seguimiento"],
  ["ganado", "Ganado"],
  ["perdido", "Perdido"],
] as const;
const SOURCES = ["manual","web","whatsapp_ia","WhatsApp","Meta Ads","Instagram","referido","otro"] as const;
const whatsappMetadata = (contact:Contact) => {
  const metadata = contact.metadata;
  if (!metadata || Array.isArray(metadata) || typeof metadata !== "object") return {} as Record<string,unknown>;
  const details = metadata["whatsapp_ia"];
  return details && !Array.isArray(details) && typeof details === "object" ? details as Record<string,unknown> : {} as Record<string,unknown>;
};
const waText = (contact:Contact,key:string) => {
  const value=whatsappMetadata(contact)[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
};
const socialUrl = (value:string|null) => {
  if (!value) return null;
  try { const url=new URL(value); return ["https:","http:"].includes(url.protocol) ? url.href : null; } catch {return null;}
};

const emptyContact = {
  full_name:"",
  brand_name:"",
  whatsapp:"",
  email:"",
  country:"Colombia",
  profession:"",
  business_type:"",
  need:"",
  solution_interest:"Sistemas con IA a la medida",
  source:"manual",
  status:"nuevo",
  next_follow_up_at:"",
  notes:"",
  consent_marketing:false,
};

function AdminCrmPage() {
  const [token,setToken]=useState("");
  const [checking,setChecking]=useState(true);
  const [loading,setLoading]=useState(false);
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [selected,setSelected]=useState<Contact|null>(null);
  const [activities,setActivities]=useState<Activity[]>([]);
  const [tasks,setTasks]=useState<Task[]>([]);
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState("todos");
  const [sourceFilter,setSourceFilter]=useState("todos");
  const [serviceFilter,setServiceFilter]=useState("todos");
  const [message,setMessage]=useState("");
  const [loginPassword,setLoginPassword]=useState("");
  const [showCreate,setShowCreate]=useState(false);
  const [showEdit,setShowEdit]=useState(false);
  const [showSecurity,setShowSecurity]=useState(false);
  const [editContact,setEditContact]=useState({...emptyContact});
  const [recoveryMode,setRecoveryMode]=useState(false);
  const recoveryActive=useRef(false);
  const recoverySessionToken=useRef("");
  const [recoveryValid,setRecoveryValid]=useState(false);
  const [newPassword,setNewPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [form,setForm]=useState({...emptyContact});
  const [editNotes,setEditNotes]=useState("");
  const [editFollowUp,setEditFollowUp]=useState("");
  const [taskTitle,setTaskTitle]=useState("");
  const [taskDue,setTaskDue]=useState("");
  const [view,setView]=useState<CrmView>("oportunidades");
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).has("calendar"))setView("configuracion");
  },[]);
  const [upcomingCount,setUpcomingCount]=useState(0);
  const [contactMeetings,setContactMeetings]=useState<Meeting[]>([]);
  const {status:whatsappStatus, refreshing:whatsappRefreshing, refresh:refreshWhatsAppStatus} =
    useWhatsAppIntegrationStatus(token);

  async function checkAccess(){
    if(recoveryActive.current)return;
    const {data,error}=await supabase.auth.getUser();
    if(recoveryActive.current)return;
    if(error || !isCrmAdministrator(data.user)){
      setToken("");
      setContacts([]);
      setSelected(null);
      setChecking(false);
      return;
    }
    const {data:sessionData}=await supabase.auth.getSession();
    if(recoveryActive.current)return;
    setToken(sessionData.session?.access_token||"");
    setChecking(false);
  }

  useEffect(()=>{
    let active=true;
    const url=new URL(window.location.href);
    if(url.searchParams.get("mode")==="recovery" || window.location.hash.includes("recovery")){
      recoveryActive.current=true;
      setRecoveryMode(true);
      setChecking(false);
    }
    const {data:subscription}=supabase.auth.onAuthStateChange((event,session)=>{
      if(!active)return;
      if(event==="PASSWORD_RECOVERY"){
        recoveryActive.current=true;
        const valid=!!session && isCrmAdministrator(session.user);
        recoverySessionToken.current=valid ? session.access_token : "";
        setRecoveryValid(valid);
        setRecoveryMode(true);
        setToken("");
        setContacts([]);
        setSelected(null);
        setChecking(false);
        return;
      }
      if(recoveryActive.current){
        if(event==="SIGNED_OUT"){
          recoverySessionToken.current="";
          setRecoveryValid(false);
        }
        return;
      }
      queueMicrotask(()=>{if(active) void checkAccess();});
    });
    void checkAccess();
    return()=>{active=false;subscription.subscription.unsubscribe();};
  },[]);

  async function loadContacts(){
    if(!token || recoveryActive.current)return;
    setLoading(true);
    const {data,error}=await supabase.from("crm_contacts").select("*").order("created_at",{ascending:false}).limit(500);
    if(error)setMessage("No pude cargar los contactos del CRM.");
    else setContacts(data||[]);
    setLoading(false);
  }

  useEffect(()=>{void loadContacts();},[token]);

  useEffect(()=>{
    if(!token || recoveryActive.current)return;
    let active=true;
    const refresh=()=>{if(active&&!document.hidden)void loadContacts();};
    const timer=window.setInterval(refresh,15000);
    const onFocus=()=>refresh();
    const onVisibility=()=>{if(!document.hidden)refresh();};
    window.addEventListener("focus",onFocus);
    document.addEventListener("visibilitychange",onVisibility);
    return()=>{
      active=false;
      window.clearInterval(timer);
      window.removeEventListener("focus",onFocus);
      document.removeEventListener("visibilitychange",onVisibility);
    };
  },[token]);

  async function loadUpcomingCount(){
    if(!token || recoveryActive.current)return;
    const {count,error}=await supabase.from("crm_meetings").select("id",{count:"exact",head:true})
      .gte("starts_at",new Date().toISOString()).in("status",["pendiente","confirmada"]);
    if(!error)setUpcomingCount(count||0);
  }
  useEffect(()=>{void loadUpcomingCount();},[token,view]);

  async function openContactFromMeeting(contactId:string){
    let contact=contacts.find(item=>item.id===contactId);
    if(!contact){
      const {data,error}=await supabase.from("crm_contacts").select("*").eq("id",contactId).maybeSingle();
      if(error||!data){
        setMessage("No fue posible cargar la ficha del contacto.");
        return;
      }
      contact=data;
      setContacts(items=>items.some(c=>c.id===data.id)?items:[data,...items]);
    }
    setView("oportunidades");
    await loadContext(contact);
  }

  async function loadContext(contact:Contact){
    setSelected(contact);
    setEditNotes(contact.notes||"");
    setEditFollowUp(toLocalInput(contact.next_follow_up_at));
    const [a,t,m]=await Promise.all([
      supabase.from("crm_activities").select("*").eq("contact_id",contact.id).order("created_at",{ascending:false}).limit(100),
      supabase.from("crm_tasks").select("*").eq("contact_id",contact.id).order("created_at",{ascending:false}).limit(100),
      supabase.from("crm_meetings").select("*").eq("contact_id",contact.id).order("starts_at",{ascending:false}).limit(20),
    ]);
    setActivities(a.data||[]);
    setTasks(t.data||[]);
    setContactMeetings(m.data||[]);
  }

  async function login(e:FormEvent){
    e.preventDefault();
    setLoading(true); setMessage("");
    const {data,error}=await supabase.auth.signInWithPassword({email:ADMIN_EMAIL,password:loginPassword});
    if(error || !isCrmAdministrator(data.user)){
      if(data.session) await supabase.auth.signOut();
      setMessage("Correo o contraseña incorrectos.");
    } else {
      setLoginPassword("");
    }
    setLoading(false);
  }

  async function recoverPassword(){
    setLoading(true);setMessage("");
    const {error}=await supabase.auth.resetPasswordForEmail(ADMIN_EMAIL,{redirectTo:window.location.origin+"/admin?mode=recovery"});
    setMessage(error ? "No fue posible enviar la recuperación." : "Te enviamos un enlace únicamente para restablecer la contraseña.");
    setLoading(false);
  }

  async function savePassword(e:FormEvent){
    e.preventDefault(); setMessage("");
    if(newPassword.length<8)return setMessage("La contraseña debe tener al menos 8 caracteres.");
    if(newPassword!==confirmPassword)return setMessage("Las contraseñas no coinciden.");
    setLoading(true);
    const {error}=await supabase.auth.updateUser({password:newPassword});
    if(error)setMessage("No pude actualizar la contraseña. Intenta nuevamente.");
    else {
      setMessage("Contraseña actualizada. Desde ahora puedes entrar con correo y contraseña.");
      setNewPassword("");setConfirmPassword("");setShowSecurity(false);
    }
    setLoading(false);
  }

  async function saveRecoveryPassword(e:FormEvent){
    e.preventDefault(); setMessage("");
    if(newPassword.length<8)return setMessage("La contraseña debe tener al menos 8 caracteres.");
    if(newPassword!==confirmPassword)return setMessage("Las contraseñas no coinciden.");
    const {data:sessionData}=await supabase.auth.getSession();
    const session=sessionData.session;
    const {data:userData,error:userError}=await supabase.auth.getUser();
    if(!recoveryActive.current || !recoverySessionToken.current ||
      !session || session.access_token!==recoverySessionToken.current ||
      (session.expires_at!==undefined && session.expires_at<=Date.now()/1000) ||
      userError || !isCrmAdministrator(userData.user)){
      setRecoveryValid(false);
      setMessage("El enlace de recuperación no es válido o ya venció. Solicita uno nuevo.");
      return;
    }
    setLoading(true);
    const {error}=await supabase.auth.updateUser({password:newPassword});
    if(error){
      setMessage("No pude guardar la nueva contraseña. Solicita un nuevo enlace e inténtalo otra vez.");
      setLoading(false);
      return;
    }
    await supabase.auth.signOut();
    recoverySessionToken.current="";
    recoveryActive.current=false;
    setRecoveryValid(false);
    setToken("");
    setRecoveryMode(false);
    setNewPassword("");
    setConfirmPassword("");
    window.history.replaceState({},document.title,"/admin");
    setMessage("Contraseña actualizada correctamente. Ya puedes entrar con tu correo y la nueva contraseña.");
    setLoading(false);
  }

  async function logout(){
    setToken("");setContacts([]);setSelected(null);setActivities([]);setTasks([]);setMessage("");
    await supabase.auth.signOut();
  }

  async function createContact(e:FormEvent){
    e.preventDefault(); setMessage("");
    if(!form.full_name.trim())return setMessage("El nombre del contacto es obligatorio.");
    setLoading(true);
    const payload={
      full_name:form.full_name.trim(),
      brand_name:nullIfEmpty(form.brand_name),
      whatsapp:nullIfEmpty(form.whatsapp),
      email:nullIfEmpty(form.email),
      country:nullIfEmpty(form.country),
      profession:nullIfEmpty(form.profession),
      business_type:nullIfEmpty(form.business_type),
      need:nullIfEmpty(form.need),
      solution_interest:nullIfEmpty(form.solution_interest),
      source:form.source,
      status:form.status,
      next_follow_up_at:form.next_follow_up_at ? new Date(form.next_follow_up_at).toISOString() : null,
      notes:nullIfEmpty(form.notes),
      consent_service:true,
      consent_marketing:form.consent_marketing,
      consent_at:new Date().toISOString(),
      agent_enabled:false,
      agent_status:"pendiente",
    };
    const {data,error}=await supabase.from("crm_contacts").insert(payload).select("*").single();
    if(error||!data){setMessage("No pude crear el contacto.");setLoading(false);return;}
    await supabase.from("crm_activities").insert({
      contact_id:data.id,activity_type:"contact_created",actor_type:"admin",channel:"crm",
      body:"Contacto creado manualmente desde el CRM.",
    });
    setContacts(items=>[data,...items]);
    setForm({...emptyContact});
    setShowCreate(false);
    await loadContext(data);
    setMessage("Contacto creado correctamente.");
    setLoading(false);
  }

  async function updateStatus(contact:Contact,status:string){
    const patch:TablesUpdate<"crm_contacts">={status,updated_at:new Date().toISOString()};
    if(status==="contactado")patch.last_contact_at=new Date().toISOString();
    const {data,error}=await supabase.from("crm_contacts").update(patch).eq("id",contact.id).select("*").single();
    if(error||!data)return setMessage("No pude actualizar la etapa.");
    await supabase.from("crm_activities").insert({
      contact_id:contact.id,activity_type:"status_changed",actor_type:"admin",channel:"crm",
      body:`Etapa actualizada a ${statusLabel(status)}.`,
    });
    setContacts(items=>items.map(item=>item.id===data.id?data:item));
    await loadContext(data);
  }

  function openEditContact(contact:Contact){
    setEditContact({
      full_name:contact.full_name||"",
      brand_name:contact.brand_name||"",
      whatsapp:contact.whatsapp||"",
      email:contact.email||"",
      country:contact.country||"Colombia",
      profession:contact.profession||"",
      business_type:contact.business_type||"",
      need:contact.need||"",
      solution_interest:contact.solution_interest||"Sistemas con IA a la medida",
      source:contact.source||"manual",
      status:contact.status||"nuevo",
      next_follow_up_at:toLocalInput(contact.next_follow_up_at),
      notes:contact.notes||"",
      consent_marketing:Boolean(contact.consent_marketing),
    });
    setShowEdit(true);
    setMessage("");
  }

  async function saveContactEdit(e:FormEvent){
    e.preventDefault();
    if(!selected)return;
    if(!editContact.full_name.trim())return setMessage("El nombre del contacto es obligatorio.");
    setLoading(true);setMessage("");
    const patch:TablesUpdate<"crm_contacts">={
      full_name:editContact.full_name.trim(),
      brand_name:nullIfEmpty(editContact.brand_name),
      whatsapp:nullIfEmpty(editContact.whatsapp),
      email:nullIfEmpty(editContact.email),
      country:nullIfEmpty(editContact.country),
      profession:nullIfEmpty(editContact.profession),
      business_type:nullIfEmpty(editContact.business_type),
      need:nullIfEmpty(editContact.need),
      solution_interest:nullIfEmpty(editContact.solution_interest),
      updated_at:new Date().toISOString(),
    };
    const {data,error}=await supabase.from("crm_contacts").update(patch).eq("id",selected.id).select("*").single();
    if(error||!data){setMessage("No pude guardar los cambios del contacto.");setLoading(false);return;}
    await supabase.from("crm_activities").insert({
      contact_id:selected.id,activity_type:"contact_updated",actor_type:"admin",channel:"crm",
      body:"Datos del contacto actualizados desde el CRM.",
    });
    setContacts(items=>items.map(item=>item.id===data.id?data:item));
    setShowEdit(false);
    await loadContext(data);
    setMessage("Datos del contacto actualizados.");
    setLoading(false);
  }

  async function saveFollowUp(){
    if(!selected)return;
    const next=editFollowUp ? new Date(editFollowUp).toISOString() : null;
    const {data,error}=await supabase.from("crm_contacts")
      .update({next_follow_up_at:next,notes:nullIfEmpty(editNotes),updated_at:new Date().toISOString()})
      .eq("id",selected.id).select("*").single();
    if(error||!data)return setMessage("No pude guardar el seguimiento.");
    await supabase.from("crm_activities").insert({
      contact_id:selected.id,activity_type:"follow_up_updated",actor_type:"admin",channel:"crm",
      body:next?"Próximo seguimiento actualizado.":"Seguimiento actualizado.",
    });
    setContacts(items=>items.map(item=>item.id===data.id?data:item));
    await loadContext(data);
    setMessage("Seguimiento guardado.");
  }

  async function createTask(e:FormEvent){
    e.preventDefault(); if(!selected||!taskTitle.trim())return;
    const {data,error}=await supabase.from("crm_tasks").insert({
      contact_id:selected.id,title:taskTitle.trim(),
      due_at:taskDue?new Date(taskDue).toISOString():null,status:"pendiente",
    }).select("*").single();
    if(error||!data)return setMessage("No pude crear la tarea.");
    setTasks(items=>[data,...items]);setTaskTitle("");setTaskDue("");
  }

  async function toggleTask(task:Task){
    const done=task.status!=="completada";
    const {data,error}=await supabase.from("crm_tasks").update({
      status:done?"completada":"pendiente",completed_at:done?new Date().toISOString():null,
    }).eq("id",task.id).select("*").single();
    if(!error&&data)setTasks(items=>items.map(i=>i.id===data.id?data:i));
  }

  const nextContactMeeting=useMemo(()=>nextUpcomingMeeting(contactMeetings),[contactMeetings]);

  const filtered=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return contacts.filter(c=>{
      const matchQ=!q||[c.full_name,c.brand_name,c.whatsapp,c.email,c.profession,c.business_type,c.source,c.status,c.need,c.solution_interest]
        .filter(Boolean).join(" ").toLowerCase().includes(q);
      const matchStatus=statusFilter==="todos"||c.status===statusFilter;
      const matchSource=sourceFilter==="todos"||c.source===sourceFilter||(sourceFilter==="whatsapp_ia"&&whatsappMetadata(c)["received"]===true);
      const matchService=serviceFilter==="todos"||serviceCategory(c.solution_interest)===serviceFilter;
      return matchQ&&matchStatus&&matchSource&&matchService;
    });
  },[contacts,query,statusFilter,sourceFilter,serviceFilter]);

  const metrics=useMemo(()=>({
    total:contacts.length,
    nuevos:contacts.filter(c=>c.status==="nuevo").length,
    citas:contacts.filter(c=>c.status==="cita_agendada").length,
    seguimiento:contacts.filter(c=>c.status==="seguimiento").length,
    ganados:contacts.filter(c=>c.status==="ganado").length,
  }),[contacts]);

  if(checking)return <main className="crm-shell crm-locked"><img src="/brand/complice-lab-logo.svg" alt="Cómplice Lab"/><div className="crm-lock-card"><span>CRM PRIVADO</span><h1>Verificando acceso…</h1></div><CrmStyles/></main>;

  if(recoveryMode)return(
    <main className="crm-shell crm-locked">
      <img src="/brand/complice-lab-logo.svg" alt="Cómplice Lab"/>
      <form className="crm-lock-card" onSubmit={saveRecoveryPassword}>
        <span>RECUPERACIÓN SEGURA</span>
        <h1>Crear nueva contraseña</h1>
        <p>Define una nueva contraseña para {ADMIN_EMAIL}. Después volverás al acceso normal del CRM.</p>
        {!recoveryValid&&<div className="crm-message">Verificando el enlace de recuperación…</div>}
        <label>Nueva contraseña</label>
        <input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Mínimo 8 caracteres" autoComplete="new-password"/>
        <label>Confirmar contraseña</label>
        <input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Repite la contraseña" autoComplete="new-password"/>
        <button type="submit" disabled={loading||!recoveryValid}>{loading?"Guardando…":"Guardar nueva contraseña"}</button>
        {message&&<p className="crm-message">{message}</p>}
      </form>
      <CrmStyles/>
    </main>
  );

  if(!token)return(
    <main className="crm-shell crm-locked">
      <img src="/brand/complice-lab-logo.svg" alt="Cómplice Lab"/>
      <form className="crm-lock-card" onSubmit={login}>
        <span>ACCESO PRIVADO</span>
        <h1>CRM de Cómplice Lab</h1>
        <p>Ingresa con tu correo administrador y contraseña.</p>
        <label>Correo</label>
        <input value={ADMIN_EMAIL} readOnly aria-label="Correo administrador"/>
        <label>Contraseña</label>
        <input type="password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} placeholder="Tu contraseña" autoComplete="current-password"/>
        <button type="submit" disabled={loading||!loginPassword}>{loading?"Entrando…":"Entrar al CRM"}</button>
        <button className="crm-link-btn" type="button" onClick={recoverPassword} disabled={loading}>Olvidé mi contraseña</button>
        {message&&<p className="crm-message">{message}</p>}
      </form>
      <CrmStyles/>
    </main>
  );

  return(
    <main className="crm-shell">
      <header className="crm-topbar">
        <img src="/brand/complice-lab-logo.svg" alt="Cómplice Lab"/>
        <div className="crm-top-actions">
          <span
            className={"crm-integration crm-whatsapp-status "+(whatsappStatus.phase==="recent"?"is-recent":whatsappStatus.phase==="error"?"is-error":"is-history")}
            title="Estado calculado con eventos recibidos en el CRM, no con la conexión directa a Meta."
          ><i/>{whatsAppReceiptLabel(whatsappStatus.phase)}</span>
          <button onClick={()=>setShowSecurity(true)}>Seguridad</button>
          <button onClick={logout}>Salir</button>
        </div>
      </header>

      <section className="crm-content">
        <nav className="crm-nav" aria-label="Secciones del CRM">
          <button className={view==="oportunidades"?"active":""} onClick={()=>setView("oportunidades")}>Oportunidades</button>
          <button className={view==="analitica"?"active":""} onClick={()=>setView("analitica")}>Embudo y métricas</button>
          <button className={view==="clientes"?"active":""} onClick={()=>setView("clientes")}>Clientes</button>
          <button className={view==="agenda"?"active":""} onClick={()=>setView("agenda")}>Agenda</button>
          <button className={view==="configuracion"?"active":""} onClick={()=>setView("configuracion")}>Configuración</button>
        </nav>
        <div className="crm-heading">
          <div><span>CRM INTERNO</span><h1>{view==="oportunidades"?"Oportunidades":view==="analitica"?"Embudo comercial":view==="clientes"?"Clientes":view==="agenda"?"Agenda":"Configuración"}</h1><p>{view==="oportunidades"?"Quién llegó, qué necesita y qué toca hacer después.":view==="analitica"?"De interés a agendamiento, asistencia y ventas reales, por canal de captación.":view==="clientes"?"Contactos, correos, WhatsApp, país y fechas, en un solo lugar.":view==="agenda"?"Videollamadas, próximos encuentros y estados de notificación.":"Disponibilidad de reservas y conexión con Google Calendar."}</p></div>
          {view==="oportunidades"&&<div className="crm-heading-actions">
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar contacto, marca, WhatsApp…"/>
            <button className="crm-secondary" onClick={()=>void loadContacts()}>Actualizar</button><button className="crm-primary" onClick={()=>setShowCreate(true)}>+ Nuevo contacto</button>
          </div>}
        </div>

        <div className="crm-notice">
          <b>{upcomingCount>0?`Tienes ${upcomingCount} diagnóstico${upcomingCount===1?"":"s"} próximo${upcomingCount===1?"":"s"}.`:"CRM activo."}</b>
          <span>Las reservas se guardan en Contactos y Agenda. WhatsApp IA: {whatsAppReceiptLabel(whatsappStatus.phase)}.
            {whatsappStatus.lastInboundAt?" Último evento registrado: "+formatWhatsAppTimestamp(whatsappStatus.lastInboundAt)+".":""}
            {" "}La recepción de eventos no confirma por sí sola la entrega de respuestas automáticas del agente.</span>
          {upcomingCount>0&&view!=="agenda"&&<button className="crm-secondary" onClick={()=>setView("agenda")}>Ver agenda</button>}
        </div>

        {view==="oportunidades"&&<>
        <div className="crm-metrics">
          <Metric label="Contactos CRM" value={metrics.total}/>
          <Metric label="Nuevos" value={metrics.nuevos}/>
          <Metric label="Etapa cita (sin verificar)" value={metrics.citas}/>
          <Metric label="Próximas citas" value={upcomingCount}/>
          <Metric label="Seguimiento" value={metrics.seguimiento}/>
          <Metric label="Ganados" value={metrics.ganados}/>
        </div>

        <div className="crm-filters">
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>
            <option value="todos">Todas las etapas</option>
            {STATUS.map(([v,l])=><option key={v} value={v}>{l}</option>)}
          </select>
          <select value={sourceFilter} onChange={e=>setSourceFilter(e.target.value)}>
            <option value="todos">Todos los orígenes</option>
            {SOURCES.map(v=><option key={v} value={v}>{v}</option>)}
          </select>
          <select aria-label="Filtrar por servicio" value={serviceFilter} onChange={e=>setServiceFilter(e.target.value)}>
            <option value="todos">Todos los servicios</option>
            {Array.from(new Set([...SERVICES,...contacts.map(contact=>serviceCategory(contact.solution_interest))])).map(value=><option key={value} value={value}>{value}</option>)}
          </select>
        </div>

        {message&&<div className="crm-alert">{message}</div>}

        <div className="crm-grid">
          <section className="crm-list">
            <div className="crm-list-head"><b>Contactos</b><span>{filtered.length}</span></div>
            {loading&&!contacts.length?<div className="crm-empty">Cargando…</div>:null}
            {!loading&&!filtered.length?<div className="crm-empty crm-empty-action"><b>Todavía no hay contactos.</b><span>Crea el primero manualmente o espera a que llegue desde la web.</span><button onClick={()=>setShowCreate(true)}>Crear primer contacto</button></div>:null}
            {filtered.map(contact=>(
              <button className={"crm-contact "+(selected?.id===contact.id?"is-active":"")} key={contact.id} onClick={()=>void loadContext(contact)}>
                <div className="crm-avatar">{initials(contact.full_name)}</div>
                <div className="crm-contact-main">
                  <b>{contact.full_name}</b>
                  <span>{contact.brand_name||contact.business_type||"Sin marca registrada"}</span>
                  <small>{contact.whatsapp||contact.email||"Sin dato de contacto"} · {contact.source==="whatsapp_ia"?"WhatsApp IA":contact.source}</small>
                  <span className="crm-service-tag">{serviceLabel(contact.solution_interest)}</span>
                  {contact.next_follow_up_at&&<em>Próximo: {formatDateTime(contact.next_follow_up_at)}</em>}
                </div>
                {(contact.source==="whatsapp_ia"||whatsappMetadata(contact)["received"]===true)&&<span className="crm-ai-label">WhatsApp IA</span>}
                <Status status={contact.status}/>
              </button>
            ))}
          </section>

          <aside className="crm-detail">
            {!selected?(
              <div className="crm-empty-detail"><span>Selecciona un contacto</span><h2>Aquí verás toda la historia antes de escribirle.</h2><p>Datos, origen, oportunidad, seguimiento, actividades y tareas en un solo lugar.</p></div>
            ):(
              <>
                <div className="crm-detail-head">
                  <div><span>CONTACTO</span><h2>{selected.full_name}</h2><p>{selected.brand_name||selected.business_type||"Sin marca registrada"}</p></div>
                  <div className="crm-detail-actions"><Status status={selected.status}/><button className="crm-edit-btn" onClick={()=>openEditContact(selected)}>Editar contacto</button></div>
                </div>

                <section className="crm-section">
                  <div className="crm-section-title"><div><h3>Identidad y contacto</h3><p>Datos del cliente. Puedes corregirlos si hubo un error y completar lo que aprendas en la conversación.</p></div><button className="crm-text-action" onClick={()=>openEditContact(selected)}>Editar</button></div>
                  <div className="crm-fields">
                    <Field label="WhatsApp" value={selected.whatsapp}/>
                    {selected.whatsapp&&<a className="crm-wa-action" href={"https://wa.me/"+selected.whatsapp.replace(/\D/g,"")} target="_blank" rel="noopener noreferrer">Responder por WhatsApp</a>}
                    {waText(selected,"redes")&&(socialUrl(waText(selected,"redes"))?<div className="crm-field"><span>Redes</span><a href={socialUrl(waText(selected,"redes"))!} target="_blank" rel="noopener noreferrer">{waText(selected,"redes")}</a></div>:<Field label="Redes" value={waText(selected,"redes")}/>)}
                    <Field label="Ciudad / país" value={waText(selected,"pais_ciudad")}/>
                    <Field label="Correo" value={selected.email}/>
                    <Field label="Marca / empresa" value={selected.brand_name}/>
                    <Field label="País" value={selected.country}/>
                    {(selected.profession||selected.business_type)&&<>
                      <Field label="Profesión" value={selected.profession}/>
                      <Field label="Tipo de negocio" value={selected.business_type}/>
                    </>}
                  </div>
                </section>

                <section className="crm-section">
                  <div className="crm-section-title"><div><h3>Oportunidad</h3><p>Información comercial que se completa a medida que entiendes el negocio.</p></div><button className="crm-text-action" onClick={()=>openEditContact(selected)}>Editar</button></div>
                  <div className="crm-fields">
                    <Field label="Qué necesita" value={selected.need} wide/>
                    <Field label="Profesionales o sedes" value={waText(selected,"profesionales_o_sedes")}/>
                    <Field label="Urgencia" value={waText(selected,"urgencia")}/>
                    <Field label="Sitio web" value={waText(selected,"tiene_pagina_web")}/>
                    <Field label="Servicio de interés" value={serviceLabel(selected.solution_interest)} wide/>
                  </div>
                  <label className="crm-control-label">Etapa comercial</label>
                  <select className="crm-control" value={selected.status} onChange={e=>void updateStatus(selected,e.target.value)}>
                    {STATUS.map(([v,l])=><option key={v} value={v}>{l}</option>)}
                  </select>
                </section>

                {selected.whatsapp&&<ContactConversation key={selected.id+":"+selected.whatsapp} contactId={selected.id} accessToken={token}/>}

                <section className="crm-section">
                  <h3>Próxima reunión</h3>
                  {nextContactMeeting?<div className="crm-field wide">
                    <span>{formatMeetingDate(nextContactMeeting.starts_at)} · Hora de Colombia</span>
                    <b>{meetingStatusLabel(nextContactMeeting.status)} · {nextContactMeeting.service_interest||nextContactMeeting.title}</b>
                  </div>:<span className="crm-muted">No hay reuniones próximas confirmadas o pendientes.</span>}
                  <h3 style={{marginTop:20}}>Reuniones del contacto</h3>
                  {!contactMeetings.length&&<span className="crm-muted">Todavía no hay videollamadas agendadas.</span>}
                  {contactMeetings.map(meeting=><div className="crm-field wide" key={meeting.id} style={{marginBottom:8}}>
                    <span>{formatMeetingDate(meeting.starts_at)} · Hora de Colombia</span>
                    <b>{meetingStatusLabel(meeting.status)} · {meeting.service_interest||meeting.title}</b>
                  </div>)}
                  {contactMeetings.length>0&&<button className="crm-secondary" onClick={()=>setView("agenda")}>Abrir Agenda</button>}
                </section>

                <section className="crm-section">
                  <div className="crm-section-title"><div><h3>Origen</h3><p>Dato automático para medir qué canal y campaña generan oportunidades. Se conserva como historial y no se edita aquí.</p></div></div>
                  <div className="crm-fields">
                    <Field label="Canal" value={selected.source}/>
                    <Field label="Detalle" value={selected.source_detail||waText(selected,"origen")}/>
                    <Field label="UTM source" value={selected.utm_source}/>
                    <Field label="UTM campaign" value={selected.utm_campaign}/>
                  </div>
                </section>

                <section className="crm-section">
                  <h3>Seguimiento</h3>
                  <label className="crm-control-label">Próxima acción</label>
                  <input className="crm-control" type="datetime-local" value={editFollowUp} onChange={e=>setEditFollowUp(e.target.value)}/>
                  <label className="crm-control-label">Notas</label>
                  <textarea className="crm-control crm-textarea" value={editNotes} onChange={e=>setEditNotes(e.target.value)} placeholder="Contexto comercial, objeciones, acuerdos…"/>
                  <button className="crm-secondary" onClick={()=>void saveFollowUp()}>Guardar seguimiento</button>
                </section>

                <section className="crm-section">
                  <h3>Permisos e integración</h3>
                  <div className="crm-permissions">
                    <span>Respuesta a solicitud <b>{selected.consent_service?"Autorizada":"No registrada"}</b></span>
                    <span>Marketing adicional <b>{selected.consent_marketing?"Autorizado":"No autorizado"}</b></span>
                    <span>WhatsApp IA → CRM <b>{selected.source==="whatsapp_ia"||whatsappMetadata(selected)["received"]===true||activities.some(a=>a.channel==="whatsapp_ia")?"Registros asociados a este contacto":"Sin eventos de WhatsApp IA en esta ficha"}</b></span>
                    <span>Respuestas automáticas del agente <b>Entrega no verificable desde este CRM</b></span>
                  </div>
                </section>

                <section className="crm-section">
                  <h3>Tareas</h3>
                  <form className="crm-task-form" onSubmit={createTask}>
                    <input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Ej. Enviar propuesta"/>
                    <input type="datetime-local" value={taskDue} onChange={e=>setTaskDue(e.target.value)}/>
                    <button className="crm-secondary" type="submit">Añadir</button>
                  </form>
                  <div className="crm-task-list">
                    {!tasks.length&&<span className="crm-muted">No hay tareas para este contacto.</span>}
                    {tasks.map(task=><button key={task.id} className={"crm-task "+(task.status==="completada"?"is-done":"")} onClick={()=>void toggleTask(task)}>
                      <i>{task.status==="completada"?"✓":""}</i><span><b>{task.title}</b><small>{task.due_at?formatDateTime(task.due_at):"Sin fecha"}</small></span>
                    </button>)}
                  </div>
                </section>

                <section className="crm-section">
                  <h3>Actividad</h3>
                  <div className="crm-timeline">
                    {!activities.length&&<span className="crm-muted">Todavía no hay actividad registrada.</span>}
                    {activities.map(a=><div key={a.id} className="crm-activity"><i/><div><b>{activityLabel(a.activity_type)}</b><p>{a.body||"Actividad registrada"}</p><small>{formatDateTime(a.created_at)}</small></div></div>)}
                  </div>
                </section>
              </>
            )}
          </aside>
        </div>
        </>}
        {view==="analitica"&&<CrmFunnelDashboard/>}
        {view==="clientes"&&<CrmClientsList onOpen={id=>void openContactFromMeeting(id)}/>}
        {view==="agenda"&&<CrmAgenda onOpenContact={openContactFromMeeting} onChanged={()=>void loadUpcomingCount()} onOpenReview={()=>setView("configuracion")}/>}
        {view==="configuracion"&&<div className="clb-admin-config"><CrmWhatsAppIntegrationDetails status={whatsappStatus} refreshing={whatsappRefreshing} onRefresh={()=>void refreshWhatsAppStatus()}/><RailwayConversationReconciler accessToken={token} onImport={()=>{void loadContacts();void refreshWhatsAppStatus();}}/><CalendarConnectionSettings/><CrmBookingSettings/></div>}
      </section>

      {showCreate&&<div className="crm-modal-backdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setShowCreate(false);}}>
        <form className="crm-modal" onSubmit={createContact}>
          <div className="crm-modal-head"><div><span>NUEVA OPORTUNIDAD</span><h2>Crear contacto</h2></div><button type="button" onClick={()=>setShowCreate(false)}>×</button></div>
          <div className="crm-form-grid">
            <Input label="Nombre y apellido *" value={form.full_name} onChange={v=>setForm({...form,full_name:v})}/>
            <Input label="Marca / empresa" value={form.brand_name} onChange={v=>setForm({...form,brand_name:v})}/>
            <Input label="WhatsApp" value={form.whatsapp} onChange={v=>setForm({...form,whatsapp:v})}/>
            <Input label="Correo" value={form.email} onChange={v=>setForm({...form,email:v})}/>
            <Input label="País" value={form.country} onChange={v=>setForm({...form,country:v})}/>
            <Input label="Profesión" value={form.profession} onChange={v=>setForm({...form,profession:v})}/>
            <Input label="Tipo de negocio" value={form.business_type} onChange={v=>setForm({...form,business_type:v})}/>
            <Select label="Origen" value={form.source} options={SOURCES as unknown as string[]} onChange={v=>setForm({...form,source:v})}/>
            <Select label="Servicio de interés" value={form.solution_interest} options={SERVICES as unknown as string[]} onChange={v=>setForm({...form,solution_interest:v})}/>
            <Select label="Estado inicial" value={form.status} options={STATUS.map(([v])=>v)} labels={Object.fromEntries(STATUS)} onChange={v=>setForm({...form,status:v})}/>
            <Input label="Próximo seguimiento" type="datetime-local" value={form.next_follow_up_at} onChange={v=>setForm({...form,next_follow_up_at:v})}/>
            <label className="crm-input wide"><span>Qué necesita</span><textarea value={form.need} onChange={e=>setForm({...form,need:e.target.value})}/></label>
            <label className="crm-input wide"><span>Notas</span><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
            <label className="crm-check wide"><input type="checkbox" checked={form.consent_marketing} onChange={e=>setForm({...form,consent_marketing:e.target.checked})}/><span>El contacto autorizó comunicaciones de marketing adicionales.</span></label>
          </div>
          <div className="crm-modal-actions"><button type="button" onClick={()=>setShowCreate(false)}>Cancelar</button><button className="crm-primary" type="submit" disabled={loading}>{loading?"Guardando…":"Guardar contacto"}</button></div>
        </form>
      </div>}

      {showEdit&&selected&&<div className="crm-modal-backdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setShowEdit(false);}}>
        <form className="crm-modal" onSubmit={saveContactEdit}>
          <div className="crm-modal-head"><div><span>EDITAR CONTACTO</span><h2>Corregir y completar información</h2><p className="crm-modal-copy">Aquí corriges datos del contacto y enriqueces la oportunidad. Origen, UTM, reuniones y actividad histórica permanecen intactos.</p></div><button type="button" onClick={()=>setShowEdit(false)}>×</button></div>
          <div className="crm-form-grid">
            <Input label="Nombre y apellido *" value={editContact.full_name} onChange={v=>setEditContact({...editContact,full_name:v})}/>
            <Input label="Marca / empresa" value={editContact.brand_name} onChange={v=>setEditContact({...editContact,brand_name:v})}/>
            <Input label="WhatsApp" value={editContact.whatsapp} onChange={v=>setEditContact({...editContact,whatsapp:v})}/>
            <Input label="Correo" type="email" value={editContact.email} onChange={v=>setEditContact({...editContact,email:v})}/>
            <Input label="País" value={editContact.country} onChange={v=>setEditContact({...editContact,country:v})}/>
            <Input label="Profesión" value={editContact.profession} onChange={v=>setEditContact({...editContact,profession:v})}/>
            <Input label="Tipo de negocio" value={editContact.business_type} onChange={v=>setEditContact({...editContact,business_type:v})}/>
            <Select label="Servicio de interés" value={editContact.solution_interest} options={SERVICES.includes(editContact.solution_interest as typeof SERVICES[number])?[...SERVICES]:[...SERVICES,editContact.solution_interest]} onChange={v=>setEditContact({...editContact,solution_interest:v})}/>
            <label className="crm-input wide"><span>Qué necesita</span><textarea value={editContact.need} onChange={e=>setEditContact({...editContact,need:e.target.value})} placeholder="Problema, necesidad u oportunidad detectada durante la conversación."/></label>
          </div>
          <div className="crm-modal-actions"><button type="button" onClick={()=>setShowEdit(false)}>Cancelar</button><button className="crm-primary" type="submit" disabled={loading}>{loading?"Guardando…":"Guardar cambios"}</button></div>
        </form>
      </div>}

      {showSecurity&&<div className="crm-modal-backdrop" onMouseDown={e=>{if(e.currentTarget===e.target)setShowSecurity(false);}}>
        <form className="crm-modal crm-security" onSubmit={savePassword}>
          <div className="crm-modal-head"><div><span>SEGURIDAD</span><h2>Establecer o cambiar contraseña</h2></div><button type="button" onClick={()=>setShowSecurity(false)}>×</button></div>
          <p>Hazlo ahora si esta es tu primera sesión. Después entrarás siempre con {ADMIN_EMAIL} y esta contraseña.</p>
          <Input label="Nueva contraseña" type="password" value={newPassword} onChange={setNewPassword}/>
          <Input label="Confirmar contraseña" type="password" value={confirmPassword} onChange={setConfirmPassword}/>
          <div className="crm-modal-actions"><button type="button" onClick={()=>setShowSecurity(false)}>Cancelar</button><button className="crm-primary" type="submit" disabled={loading}>Guardar contraseña</button></div>
        </form>
      </div>}
      <CrmStyles/>
    </main>
  );
}

function Metric({label,value}:{label:string;value:number}){return <div className="crm-metric"><span>{label}</span><b>{value}</b></div>;}
function Field({label,value,wide=false}:{label:string;value:string|null;wide?:boolean}){return <div className={"crm-field "+(wide?"wide":"")}><span>{label}</span><b>{value||"—"}</b></div>;}
function Status({status}:{status:string}){return <span className={"crm-status status-"+status}>{statusLabel(status)}</span>;}
function Input({label,value,onChange,type="text"}:{label:string;value:string;onChange:(v:string)=>void;type?:string}){return <label className="crm-input"><span>{label}</span><input type={type} value={value} onChange={e=>onChange(e.target.value)}/></label>;}
function Select({label,value,options,labels,onChange}:{label:string;value:string;options:string[];labels?:Record<string,string>;onChange:(v:string)=>void}){return <label className="crm-input"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o} value={o}>{labels?.[o]||o}</option>)}</select></label>;}
function nullIfEmpty(v:string){const t=v.trim();return t||null;}
function initials(v:string){return v.split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();}
function statusLabel(v:string){return STATUS.find(([x])=>x===v)?.[1]||v.replaceAll("_"," ");}
function activityLabel(v:string){return ({contact_created:"Contacto creado",contact_updated:"Contacto actualizado",status_changed:"Etapa actualizada",follow_up_updated:"Seguimiento actualizado",meeting_booked:"Videollamada agendada",lead_creado:"Prospecto recibido por WhatsApp IA",diagnostico_solicitado:"Diagnóstico solicitado por WhatsApp IA",cita_confirmada:"Cita informada por el agente",escalado_a_humano:"Solicitó atención humana",no_interesado:"No interesado",opt_out:"Solicitó no recibir más mensajes",recordatorio_asistencia_enviado:"Recordatorio de asistencia registrado por el agente",asistencia_confirmada:"Asistencia confirmada con el agente",asistencia_rechazada:"Asistencia rechazada · cita cancelada",asistencia_dudosa:"Cliente con dudas · asistencia por confirmar"} as Record<string,string>)[v]||v.replaceAll("_"," ");}
function formatDateTime(v:string){return new Intl.DateTimeFormat("es-CO",{dateStyle:"medium",timeStyle:"short"}).format(new Date(v));}
function toLocalInput(v:string|null){if(!v)return"";const d=new Date(v);const offset=d.getTimezoneOffset();return new Date(d.getTime()-offset*60000).toISOString().slice(0,16);}

function CrmStyles(){return <style>{`
:root{font-family:"Montserrat",system-ui,sans-serif;color:#0d1830;background:#f4f7ff}*{box-sizing:border-box}body{margin:0;background:#f4f7ff}.crm-shell{min-height:100vh;background:radial-gradient(circle at 85% 8%,#e9e5ff 0,transparent 28%),radial-gradient(circle at 8% 10%,#def6ff 0,transparent 31%),#f7f9ff;color:#0b1530}.crm-topbar{height:76px;padding:0 4vw;display:flex;align-items:center;justify-content:space-between;background:rgba(255,255,255,.9);backdrop-filter:blur(18px);border-bottom:1px solid #e2e8f2;position:sticky;top:0;z-index:20}.crm-topbar img,.crm-locked>img{width:150px;height:auto}.crm-top-actions{display:flex;align-items:center;gap:10px}.crm-top-actions button,.crm-modal-head button{border:1px solid #dae2ee;background:#fff;border-radius:999px;padding:9px 14px;cursor:pointer}.crm-integration{display:flex;align-items:center;gap:8px;font-size:12px;color:#65748d;background:#f7f8fc;border:1px solid #e3e8f0;border-radius:999px;padding:9px 12px}.crm-integration i{width:8px;height:8px;border-radius:50%;background:#f3a01a}.crm-content{max-width:1450px;margin:auto;padding:38px 4vw 72px}.crm-heading{display:flex;justify-content:space-between;gap:24px;align-items:end;margin-bottom:18px}.crm-heading>div:first-child>span,.crm-detail-head>div>span,.crm-modal-head span,.crm-lock-card>span{font-size:11px;font-weight:800;letter-spacing:.12em;color:#3568ee}.crm-heading h1{font:700 42px/1 "Poppins",sans-serif;letter-spacing:-.045em;margin:7px 0 8px}.crm-heading p{margin:0;color:#687791}.crm-heading-actions{display:flex;gap:10px;align-items:center}.crm-heading-actions input{width:360px;height:48px;border:1px solid #dbe3ef;border-radius:16px;padding:0 15px;font:inherit;background:#fff}.crm-primary{border:0!important;background:linear-gradient(90deg,#176ae8,#7254ed)!important;color:#fff!important;border-radius:14px!important;padding:14px 18px!important;font-weight:800;cursor:pointer}.crm-notice{display:flex;gap:10px;align-items:center;background:#fff9ea;border:1px solid #f2dfaa;color:#765818;border-radius:16px;padding:11px 15px;margin-bottom:14px;font-size:12px}.crm-metrics{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-bottom:14px}.crm-metric{background:#fff;border:1px solid #e0e6f1;border-radius:18px;padding:16px 18px;box-shadow:0 10px 25px rgba(44,70,125,.05)}.crm-metric span{display:block;color:#71809a;font-size:11px}.crm-metric b{display:block;font:700 26px/1 "Poppins",sans-serif;margin-top:6px}.crm-filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}.crm-filters select,.crm-control{height:44px;border:1px solid #dce3ef;border-radius:12px;padding:0 12px;background:#fff;font:inherit;color:#17233a}.crm-grid{display:grid;grid-template-columns:minmax(0,.82fr) minmax(0,1.38fr);gap:16px}.crm-list,.crm-detail{background:#fff;border:1px solid #e0e6f1;border-radius:24px;box-shadow:0 22px 55px rgba(39,66,120,.075);overflow:hidden}.crm-list{align-self:start;max-height:760px;overflow:auto}.crm-list-head{padding:17px 18px;border-bottom:1px solid #e7ebf3;display:flex;justify-content:space-between;position:sticky;top:0;background:#fff;z-index:2}.crm-list-head span{background:#eff4ff;padding:4px 9px;border-radius:999px;font-size:11px}.crm-contact{width:100%;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:11px;align-items:center;padding:14px 16px;background:#fff;border:0;border-bottom:1px solid #edf0f5;text-align:left;cursor:pointer}.crm-contact:hover,.crm-contact.is-active{background:#f3f7ff}.crm-avatar{width:42px;height:42px;border-radius:13px;background:linear-gradient(135deg,#2569ea,#7457ed);color:#fff;display:grid;place-items:center;font-weight:800}.crm-contact-main b{display:block;font-size:13px}.crm-contact-main span{display:block;color:#687791;font-size:11px;margin-top:2px}.crm-contact-main small{display:block;color:#96a1b4;font-size:10px;margin-top:4px}.crm-contact-main em{display:block;color:#5b5be6;font-size:10px;font-style:normal;margin-top:5px}.crm-service-tag{display:inline-flex!important;max-width:100%;width:fit-content;margin-top:7px!important;padding:5px 9px;border:1px solid #d8e4ff;border-radius:99px;background:#edf3ff;color:#2b5cb7!important;font-size:10px!important;font-weight:750;line-height:1.4;white-space:normal}.crm-ai-label{font-size:10px;font-weight:800;color:#3155a7;background:#eaf2ff;padding:6px 9px;border-radius:999px;white-space:nowrap}.crm-wa-action{display:inline-flex;align-items:center;justify-content:center;color:#126e4b;background:#e7f8ee;border:1px solid #c7edd9;border-radius:12px;padding:9px 11px;font-size:12px;font-weight:700;text-decoration:none;min-height:42px}.crm-wa-action:hover{background:#d5f1e2}.crm-field a{color:#315bd4;overflow-wrap:anywhere}.crm-status{display:inline-flex;align-items:center;border-radius:999px;padding:6px 8px;font-size:9px;font-weight:800;background:#eef2f8;color:#5f6d83}.status-nuevo{background:#fff0d9;color:#a86400}.status-contactado,.status-calificado{background:#e8f1ff;color:#2760d8}.status-cita_agendada{background:#e3f8ee;color:#128454}.status-propuesta,.status-seguimiento{background:#efeaff;color:#674de1}.status-ganado{background:#daf8e8;color:#0f8652}.status-perdido{background:#ffe8ec;color:#b92f48}.crm-detail{padding:22px;min-height:560px}.crm-detail-head{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;padding-bottom:18px;border-bottom:1px solid #e9edf4}.crm-detail-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;justify-content:flex-end}.crm-edit-btn,.crm-text-action{border:1px solid #cdd8eb;background:#fff;color:#214caa;border-radius:11px;padding:8px 11px;font-weight:700;cursor:pointer}.crm-text-action{padding:6px 9px;font-size:11px}.crm-section-title{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:12px}.crm-section-title h3{margin:0!important}.crm-section-title p{margin:4px 0 0;color:#7b879b;font-size:10px;line-height:1.45;max-width:620px}.crm-modal-copy{color:#6b7892;font-size:12px;line-height:1.5;max-width:680px;margin:7px 0 0}.crm-detail-head h2{font:700 29px/1 "Poppins",sans-serif;letter-spacing:-.035em;margin:6px 0}.crm-detail-head p{margin:0;color:#6b7892}.crm-section{padding:18px 0;border-bottom:1px solid #edf0f5}.crm-section:last-child{border-bottom:0}.crm-section h3{font:700 15px/1.2 "Poppins",sans-serif;margin:0 0 12px}.crm-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}.crm-field{background:#f7f9fd;border:1px solid #e7ebf3;border-radius:13px;padding:12px}.crm-field.wide{grid-column:1/-1}.crm-field span{display:block;color:#7a879d;font-size:10px;margin-bottom:4px}.crm-field b{font-size:12px;line-height:1.45}.crm-control{width:100%}.crm-control-label{display:block;font-size:11px;color:#6b7892;margin:10px 0 6px}.crm-textarea{height:90px;padding:12px;resize:vertical}.crm-secondary{border:1px solid #cdd8eb;background:#fff;color:#214caa;border-radius:12px;padding:10px 13px;font-weight:700;cursor:pointer;margin-top:9px}.crm-permissions{display:grid;gap:8px;background:linear-gradient(135deg,#edf6ff,#f1edff);border-radius:15px;padding:14px}.crm-permissions span{display:flex;justify-content:space-between;gap:12px;font-size:11px;color:#60708b}.crm-permissions b{color:#1b2943}.crm-task-form{display:grid;grid-template-columns:1fr 190px auto;gap:8px}.crm-task-form input{height:42px;border:1px solid #dce3ef;border-radius:11px;padding:0 10px;font:inherit}.crm-task-form .crm-secondary{margin:0}.crm-task-list{display:grid;gap:7px;margin-top:10px}.crm-task{display:flex;align-items:center;gap:10px;width:100%;border:1px solid #e4e9f2;background:#fff;border-radius:12px;padding:10px;text-align:left;cursor:pointer}.crm-task i{width:20px;height:20px;border:1px solid #aab8ce;border-radius:6px;display:grid;place-items:center;color:#fff;font-style:normal}.crm-task.is-done{opacity:.65}.crm-task.is-done i{background:#25ad72;border-color:#25ad72}.crm-task span{display:grid;gap:2px}.crm-task b{font-size:11px}.crm-task small{font-size:9px;color:#8290a7}.crm-timeline{display:grid;gap:12px}.crm-activity{display:grid;grid-template-columns:12px 1fr;gap:10px}.crm-activity>i{width:8px;height:8px;border-radius:50%;background:#4f63ee;margin-top:5px;box-shadow:0 0 0 4px #edf0ff}.crm-activity b{font-size:11px}.crm-activity p{font-size:11px;color:#687791;margin:3px 0}.crm-activity small{font-size:9px;color:#94a0b3}.crm-muted{color:#8692a6;font-size:11px}.crm-empty,.crm-empty-detail{padding:32px;color:#7b879b}.crm-empty-action{display:grid;gap:10px}.crm-empty-action b{color:#1a2740}.crm-empty-action button{justify-self:start;border:0;background:#eef3ff;color:#295cce;border-radius:11px;padding:10px 12px;font-weight:700;cursor:pointer}.crm-empty-detail{min-height:500px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}.crm-empty-detail h2{font:700 28px/1.15 "Poppins",sans-serif;max-width:480px;letter-spacing:-.03em;margin:8px 0}.crm-empty-detail p{max-width:520px}.crm-alert,.crm-message{padding:11px 13px;border-radius:13px;background:#fff5df;color:#8f6400;margin:10px 0;font-size:12px}.crm-locked{display:grid;grid-template-columns:minmax(0,1fr);place-items:center;align-content:center;gap:24px;padding:32px clamp(16px,5vw,32px)}.crm-lock-card{width:min(520px,100%);padding:30px;background:#fff;border:1px solid #dfe6f2;border-radius:26px;box-shadow:0 28px 70px rgba(37,67,127,.12);display:grid;gap:10px}.crm-lock-card h1{font:700 34px/1.05 "Poppins",sans-serif;letter-spacing:-.04em;margin:4px 0}.crm-lock-card p{color:#697891;line-height:1.55;margin:0 0 6px}.crm-lock-card label{font-size:11px;font-weight:700;color:#53617b}.crm-lock-card input{min-width:0;height:46px;border:1px solid #dce3ef;border-radius:12px;padding:0 12px;font:inherit}.crm-lock-card>button[type=submit]{border:0;border-radius:13px;background:linear-gradient(90deg,#176ae8,#7254ed);color:#fff;font-weight:800;padding:13px;cursor:pointer}.crm-link-btn{border:0;background:transparent;color:#3568ee;cursor:pointer;padding:8px}.crm-modal-backdrop{position:fixed;inset:0;background:rgba(10,20,42,.38);backdrop-filter:blur(5px);display:grid;place-items:center;padding:24px;z-index:50}.crm-modal{width:min(860px,96vw);max-height:90vh;overflow:auto;background:#fff;border-radius:24px;padding:24px;box-shadow:0 40px 110px rgba(12,28,63,.3)}.crm-security{width:min(560px,96vw)}.crm-modal-head{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px}.crm-modal-head h2{font:700 29px/1 "Poppins",sans-serif;margin:5px 0}.crm-modal-head>button{font-size:22px;line-height:1;padding:7px 11px}.crm-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.crm-input{display:grid;gap:6px}.crm-input.wide,.crm-check.wide{grid-column:1/-1}.crm-input span{font-size:11px;font-weight:700;color:#596982}.crm-input input,.crm-input select,.crm-input textarea{width:100%;border:1px solid #dce3ef;border-radius:11px;padding:11px;font:inherit;background:#fff}.crm-input textarea{min-height:80px;resize:vertical}.crm-check{display:flex;gap:9px;align-items:flex-start;font-size:11px;color:#60708a}.crm-modal-actions{display:flex;justify-content:flex-end;gap:9px;margin-top:18px}.crm-modal-actions>button:not(.crm-primary){border:1px solid #dce3ef;background:#fff;border-radius:12px;padding:11px 14px;cursor:pointer}
@media(max-width:1050px){.crm-shell .crm-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:980px){.crm-grid{grid-template-columns:1fr}.crm-heading{align-items:stretch;flex-direction:column}.crm-heading-actions{width:100%}.crm-heading-actions input{flex:1;width:auto}.crm-metrics{grid-template-columns:repeat(3,1fr)}.crm-list{max-height:none}.crm-detail{min-height:unset}}
@media(max-width:680px){.crm-content{padding:26px 16px 50px}.crm-topbar{padding:0 16px}.crm-topbar img{width:132px}.crm-integration{display:none}.crm-heading h1{font-size:34px}.crm-heading-actions{flex-direction:column;align-items:stretch}.crm-heading-actions input{width:100%}.crm-metrics{grid-template-columns:1fr 1fr}.crm-notice{align-items:flex-start;flex-direction:column}.crm-contact{grid-template-columns:40px minmax(0,1fr)}.crm-contact>.crm-status{grid-column:2;justify-self:start}.crm-fields,.crm-form-grid{grid-template-columns:1fr}.crm-field.wide,.crm-input.wide,.crm-check.wide{grid-column:auto}.crm-task-form{grid-template-columns:1fr}.crm-modal-backdrop{padding:10px}.crm-modal{padding:19px}.crm-detail-head{flex-direction:column}.crm-detail-actions{justify-content:flex-start}.crm-section-title{gap:10px}.crm-top-actions button{padding:8px 10px;font-size:11px}}
/* Keep intrinsic widths within the private CRM; do not hide document overflow. */
.crm-shell .crm-grid>*,
.crm-shell .crm-heading-actions,
.crm-shell .crm-contact-main,
.crm-shell .crm-detail-head>div,
.crm-shell .crm-section-title>div,
.crm-shell .crm-fields>*,
.crm-shell .crm-form-grid>*,
.crm-shell .crm-task-form>*,
.crm-shell .clb-admin-config>*,
.crm-shell .clb-settings-grid>*{min-width:0}
.crm-shell .crm-contact-main,.crm-shell .crm-field,.crm-shell .crm-detail-head h2,.crm-shell .crm-activity p{overflow-wrap:anywhere}
.crm-shell .crm-filters select,.crm-shell .crm-control,.crm-shell .crm-input select,.crm-shell .crm-task-form input{min-width:0;max-width:100%;box-sizing:border-box}
.crm-shell .crm-contact>.crm-ai-label{grid-column:2;justify-self:start;max-width:100%;white-space:normal}
.crm-shell .crm-contact>.crm-status{grid-column:3;grid-row:1;justify-self:end}
.crm-shell .crm-modal{max-width:100%;min-width:0}
@media(max-width:680px){
 .crm-shell .crm-topbar{gap:8px;min-width:0}
 .crm-shell .crm-topbar img{width:clamp(88px,30vw,132px);min-width:0;flex-shrink:1}
 .crm-shell .crm-top-actions{gap:5px;min-width:0;flex-wrap:wrap;justify-content:flex-end}
 .crm-shell .crm-heading-actions button,.crm-shell .crm-heading-actions input{max-width:100%;min-width:0}
 .crm-shell .crm-filters{display:grid;grid-template-columns:minmax(0,1fr)}
 .crm-shell .crm-filters select{width:100%}
 .crm-shell .crm-contact>.crm-status{grid-column:2;grid-row:auto;justify-self:start}
 .crm-shell .crm-contact>.crm-ai-label{grid-column:2;justify-self:start}
 .crm-shell .crm-detail{padding:16px}
 .crm-shell .crm-section-title{flex-wrap:wrap}
 .crm-shell .crm-section-title button,.crm-shell .crm-secondary,.crm-shell .crm-primary{max-width:100%;white-space:normal;overflow-wrap:anywhere}
 .crm-shell .crm-permissions span{flex-wrap:wrap}
 .crm-shell .crm-task-form{grid-template-columns:minmax(0,1fr)}
 .crm-shell .crm-task-form input{width:100%}
 .crm-shell .crm-modal-head{gap:8px}
 .crm-shell .crm-modal-head>div{min-width:0}
 .crm-shell .crm-modal-head h2{overflow-wrap:anywhere}
 .crm-shell .crm-modal-actions{flex-wrap:wrap}
 .crm-shell .clb-duration-policy>div{min-width:0}
 .crm-shell .clb-duration-policy button{white-space:normal}
 .crm-shell .clb-range input{min-width:0;width:0}
 .crm-shell .clb-clients-pager{flex-wrap:wrap}
 .crm-shell .clb-review-tabs{flex-wrap:wrap}
 .crm-shell .clb-settings-card,.crm-shell .clb-clients{min-width:0}
 .crm-shell .clb-settings-grid input,.crm-shell .clb-exception-form input,.crm-shell .clb-exception-form select{min-width:0;width:100%;max-width:100%}
}
`}</style>;}

