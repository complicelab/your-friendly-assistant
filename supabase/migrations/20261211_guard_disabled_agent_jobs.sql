-- Prevent unused contact-created jobs when the contact's agent is disabled.
-- Apply via Lovable Cloud's migration runner, in a transaction.
-- Do not touch crm_tasks, meetings, notifications or contact records.
create or replace function public.crm_queue_new_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.agent_enabled is not true then
    return new;
  end if;
  insert into public.crm_agent_jobs(contact_id, event_type, payload)
  values (
    new.id,
    'contact.created',
    jsonb_build_object(
      'contact_id', new.id,
      'source', new.source,
      'whatsapp', new.whatsapp,
      'consent_service', new.consent_service,
      'consent_marketing', new.consent_marketing
    )
  );
  return new;
end;
$$;

-- Retain an audit trail rather than delete jobs. Only untouched, pending
-- contact-created jobs for currently disabled contacts are eligible.
update public.crm_agent_jobs as job
set status = 'cancelado',
    processed_at = now(),
    last_error = 'Cancelado preventivamente: agente del contacto desactivado.'
from public.crm_contacts as contact
where job.contact_id = contact.id
  and contact.agent_enabled is false
  and job.event_type = 'contact.created'
  and job.status = 'pendiente'
  and job.attempts = 0
  and job.processed_at is null;
