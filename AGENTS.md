<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- CRM uses the generated Cloud client for verified administrator sessions and RLS CRUD; isolated modules in src/components/crm own private UI and src/lib/crm-model owns validated rules. No account bootstrap or privileged browser client is needed for the existing administrator.
- CRM recovery stays inside /admin; only a PASSWORD_RECOVERY session event can authorize a password reset, verified against the administrator session. Public URL flags alone never authorize password updates.
- Public diagnostic booking has two valid entry points: the inline "Hablemos de tu negocio" form and the dedicated scroll-safe modal opened by external "Agendar diagnóstico" CTAs. Both must use /api/booking and the same public booking RPCs so every confirmed booking lands in the same CRM.
- Keep src/routes/index.tsx, src/data/booking/runtime.ts, src/routes/api.booking.ts, Supabase booking types and booking migrations synchronized between main and lovable-sync whenever the public booking flow changes.
- CRM booking views live in isolated src/components/crm modules and use the authenticated Cloud client under existing RLS.
- Calendar OAuth tables are server-only with RLS, no browser grants or policies; the booking-import trigger function is service-role-only to keep credentials and internal operations private.
- Google-linked booking duration and slot interval are server-owned; enforce browser update rejection through the database trigger and derive changes only from the existing verified-booking inference model.
- Attendance events use a single service-only transactional RPC with exact appointment/phone/message identity; Google cancellation uses the shared verifier via authenticated webhook callback and reconciliation, never deletes unrelated events.
- The existing WhatsApp inbound Edge Function authenticates x-clave before service-role RPC access; its RPC resolves pgcrypto through the extensions search path to keep event writes transactional and idempotent.

- Keep v10 comparison scene replacements in src/data/compare; transform only the two right-hand scene producers before the original script boots so its navigation, timers, and animation runner remain the sole rendering owner.
- Keep the eight-step system flow replacements in src/data/flow, replacing only selected ST h() producers before v10 boots; the original go(), run() and timer pool own rendering and autoplay, while delegated handlers manage manual interactions.
- Keep Marketing phone styles and its single state/timer owner in src/data/marketing; remove only the bounded legacy Marketing closure before v10 boots to avoid duplicate observers and preserve all other demos.
- Railway conversation reconciliation reads only through the agent backend's authenticated HTTPS read API (server-side bearer token, paginated, Zod-validated); never open direct PostgreSQL connections from Lovable, because Railway's TCP proxy TLS cannot be verified.
