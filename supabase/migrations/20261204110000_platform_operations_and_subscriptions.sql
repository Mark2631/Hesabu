-- Hesabu platform operations, support, marketer CRM and subscriptions.
-- Additive migration: does not rewrite existing business ledger records.
begin;

create table public.platform_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'support' check (role in ('admin', 'support')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_marketers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 120),
  email text not null,
  phone text,
  county text,
  referral_code text not null unique check (referral_code ~ '^[A-Z0-9-]{4,20}$'),
  commission_rate numeric(5,2) not null default 0 check (commission_rate between 0 and 100),
  status text not null default 'pending' check (status in ('pending', 'active', 'paused', 'inactive')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_marketers_email_unique unique (email)
);

create table public.platform_tickets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses(id) on delete set null,
  requester_user_id uuid references auth.users(id) on delete set null,
  requester_name text not null check (length(trim(requester_name)) between 2 and 120),
  requester_email text not null,
  category text not null check (category in ('inquiry', 'complaint', 'technical', 'billing', 'feature_request', 'other')),
  subject text not null check (length(trim(subject)) between 3 and 180),
  message text not null check (length(trim(message)) between 10 and 8000),
  status text not null default 'new' check (status in ('new', 'open', 'waiting_customer', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_to uuid references public.platform_members(user_id) on delete set null,
  staff_response text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_faqs (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'Getting started',
  question text not null check (length(trim(question)) between 8 and 240),
  answer text not null check (length(trim(answer)) between 10 and 6000),
  published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscription_plans (
  code text primary key check (code in ('basic', 'gold', 'diamond')),
  name text not null,
  monthly_price_kes integer not null check (monthly_price_kes >= 0),
  description text not null,
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.business_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  plan_code text not null references public.subscription_plans(code),
  status text not null default 'pending' check (status in ('pending', 'pilot', 'trialing', 'active', 'past_due', 'cancelled', 'expired')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  payment_reference text,
  payment_method text not null default 'manual' check (payment_method in ('manual', 'mpesa', 'bank')),
  notes text,
  activated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index platform_tickets_status_created_idx on public.platform_tickets(status, created_at desc);
create index platform_tickets_business_created_idx on public.platform_tickets(business_id, created_at desc) where business_id is not null;
create index platform_tickets_requester_created_idx on public.platform_tickets(requester_user_id, created_at desc) where requester_user_id is not null;
create index platform_marketers_status_created_idx on public.platform_marketers(status, created_at desc);
create index business_subscriptions_plan_status_idx on public.business_subscriptions(plan_code, status);
create index business_subscriptions_period_end_idx on public.business_subscriptions(current_period_end) where current_period_end is not null;

create or replace function app_private.is_platform_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_members pm
    where pm.user_id = auth.uid()
      and pm.status = 'active'
  );
$$;

create or replace function app_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_members pm
    where pm.user_id = auth.uid()
      and pm.role = 'admin'
      and pm.status = 'active'
  );
$$;

revoke all on function app_private.is_platform_staff() from public, anon;
revoke all on function app_private.is_platform_admin() from public, anon;
grant execute on function app_private.is_platform_staff() to authenticated;
grant execute on function app_private.is_platform_admin() to authenticated;

alter table public.platform_members enable row level security;
alter table public.platform_marketers enable row level security;
alter table public.platform_tickets enable row level security;
alter table public.platform_faqs enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.business_subscriptions enable row level security;

grant select, insert, update, delete on public.platform_members to authenticated;
grant select, insert, update, delete on public.platform_marketers to authenticated;
grant select, insert, update, delete on public.platform_tickets to authenticated;
grant select, insert, update, delete on public.platform_faqs to authenticated;
grant select on public.subscription_plans to anon, authenticated;
grant insert, update, delete on public.subscription_plans to authenticated;
grant select, insert, update, delete on public.business_subscriptions to authenticated;

create policy platform_members_read_self_or_admin
on public.platform_members for select to authenticated
using (user_id = (select auth.uid()) or (select app_private.is_platform_admin()));
create policy platform_members_admin_manage
on public.platform_members for all to authenticated
using ((select app_private.is_platform_admin()))
with check ((select app_private.is_platform_admin()));

create policy platform_marketers_staff_read
on public.platform_marketers for select to authenticated
using ((select app_private.is_platform_staff()));
create policy platform_marketers_admin_manage
on public.platform_marketers for all to authenticated
using ((select app_private.is_platform_admin()))
with check ((select app_private.is_platform_admin()));

create policy platform_tickets_customer_read
on public.platform_tickets for select to authenticated
using (requester_user_id = (select auth.uid()) or (select app_private.is_platform_staff()));
create policy platform_tickets_customer_create
on public.platform_tickets for insert to authenticated
with check (
  requester_user_id = (select auth.uid())
  and (
    business_id is null
    or exists (
      select 1 from public.business_members bm
      where bm.business_id = platform_tickets.business_id
        and bm.user_id = (select auth.uid())
        and bm.status = 'active'
    )
  )
);
create policy platform_tickets_staff_update
on public.platform_tickets for update to authenticated
using ((select app_private.is_platform_staff()))
with check ((select app_private.is_platform_staff()));
create policy platform_tickets_admin_delete
on public.platform_tickets for delete to authenticated
using ((select app_private.is_platform_admin()));

create policy platform_faqs_anon_read
on public.platform_faqs for select to anon
using (published = true);
create policy platform_faqs_authenticated_read
on public.platform_faqs for select to authenticated
using (published = true or (select app_private.is_platform_staff()));
create policy platform_faqs_staff_manage
on public.platform_faqs for all to authenticated
using ((select app_private.is_platform_staff()))
with check ((select app_private.is_platform_staff()));

create policy subscription_plans_anon_read
on public.subscription_plans for select to anon
using (active = true);
create policy subscription_plans_authenticated_read
on public.subscription_plans for select to authenticated
using (active = true or (select app_private.is_platform_staff()));
create policy subscription_plans_admin_manage
on public.subscription_plans for all to authenticated
using ((select app_private.is_platform_admin()))
with check ((select app_private.is_platform_admin()));

create policy business_subscriptions_member_read
on public.business_subscriptions for select to authenticated
using (
  (select app_private.is_platform_staff())
  or exists (
    select 1 from public.business_members bm
    where bm.business_id = business_subscriptions.business_id
      and bm.user_id = (select auth.uid())
      and bm.status = 'active'
      and bm.role in ('owner', 'manager')
  )
);
create policy business_subscriptions_staff_manage
on public.business_subscriptions for all to authenticated
using ((select app_private.is_platform_admin()))
with check ((select app_private.is_platform_admin()));

create or replace function app_private.platform_dashboard_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when app_private.is_platform_staff() then jsonb_build_object(
    'businesses', (select count(*) from public.businesses),
    'active_subscriptions', (
      (select count(*) from public.business_subscriptions where status in ('active', 'pilot', 'trialing'))
      + (select count(*) from public.businesses b where not exists (select 1 from public.business_subscriptions bs where bs.business_id = b.id))
    ),
    'pending_subscriptions', (select count(*) from public.business_subscriptions where status = 'pending'),
    'open_tickets', (select count(*) from public.platform_tickets where status in ('new', 'open', 'waiting_customer')),
    'active_marketers', (select count(*) from public.platform_marketers where status = 'active')
  ) else '{}'::jsonb end;
$$;

create or replace function public.platform_dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select app_private.platform_dashboard_summary(); $$;

create or replace function app_private.list_platform_businesses(p_limit integer default 50, p_offset integer default 0)
returns table (
  business_id uuid,
  business_name text,
  industry text,
  county text,
  created_at timestamptz,
  owner_name text,
  owner_email text,
  plan_code text,
  subscription_status text,
  payment_reference text,
  current_period_start timestamptz,
  current_period_end timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.name, b.industry, b.county, b.created_at,
    coalesce(nullif(trim(p.display_name), ''), 'Business owner'),
    coalesce(u.email, ''),
    coalesce(s.plan_code, 'basic'), coalesce(s.status, 'pilot'), s.payment_reference, s.current_period_start, s.current_period_end
  from public.businesses b
  left join public.profiles p on p.id = b.owner_id
  left join auth.users u on u.id = b.owner_id
  left join public.business_subscriptions s on s.business_id = b.id
  where app_private.is_platform_staff()
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.list_platform_businesses(p_limit integer default 50, p_offset integer default 0)
returns table (
  business_id uuid,
  business_name text,
  industry text,
  county text,
  created_at timestamptz,
  owner_name text,
  owner_email text,
  plan_code text,
  subscription_status text,
  payment_reference text,
  current_period_start timestamptz,
  current_period_end timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$ select * from app_private.list_platform_businesses(p_limit, p_offset); $$;

revoke all on function app_private.platform_dashboard_summary() from public, anon;
revoke all on function app_private.list_platform_businesses(integer, integer) from public, anon;
grant execute on function app_private.platform_dashboard_summary() to authenticated;
grant execute on function app_private.list_platform_businesses(integer, integer) to authenticated;
revoke all on function public.platform_dashboard_summary() from public, anon;
revoke all on function public.list_platform_businesses(integer, integer) from public, anon;
grant execute on function public.platform_dashboard_summary() to authenticated;
grant execute on function public.list_platform_businesses(integer, integer) to authenticated;

insert into public.subscription_plans (code, name, monthly_price_kes, description, limits, features, sort_order)
values
  ('basic', 'Basic', 199, 'Essential daily records for a small shop getting organised.',
   '{"team_members":1,"monthly_documents":25,"products":100}'::jsonb,
   '["Sales and expenses","Stock tracking","Customer and supplier balances","Basic business reports","25 document captures per month","1 team seat including owner"]'::jsonb, 1),
  ('gold', 'Gold', 299, 'More room to operate with a small team and deeper business visibility.',
   '{"team_members":3,"monthly_documents":100,"products":1000}'::jsonb,
   '["Everything in Basic","100 document captures per month","Up to 3 team seats including owner","Up to 1,000 active products","Priority support"]'::jsonb, 2),
  ('diamond', 'Diamond', 599, 'Full operating support for growing businesses with larger teams.',
   '{"team_members":10,"monthly_documents":500,"products":5000}'::jsonb,
   '["Everything in Gold","500 document captures per month","Up to 10 team seats including owner","Up to 5,000 active products","Guided onboarding"]'::jsonb, 3)
on conflict (code) do update set
  name = excluded.name,
  monthly_price_kes = excluded.monthly_price_kes,
  description = excluded.description,
  limits = excluded.limits,
  features = excluded.features,
  active = true,
  sort_order = excluded.sort_order,
  updated_at = now();

insert into public.platform_faqs (category, question, answer, published, sort_order)
values
  ('Getting started', 'How do I record my first sale?', 'Open Sales, choose Record sale, add the products and quantities, then select whether payment was received now or is still outstanding. Hesabu updates the related stock and business records together.', true, 1),
  ('Book capture', 'How do I upload a photo of my cashbook?', 'Open Sales or the Book & receipt inbox, choose Add document, then take a clear photo or select a PDF. Keep the page flat, include the full page and review the extracted suggestions before adding anything to your ledger.', true, 2),
  ('Book capture', 'Does Hesabu post AI-extracted figures automatically?', 'No. Extracted figures are suggestions only. Review the date, amounts and descriptions, correct anything that is wrong, and explicitly approve entries before they become business records.', true, 3),
  ('Uploads', 'Can I remove a document I uploaded by mistake?', 'Yes. Open the Book & receipt inbox, find the document and use Cancel or Delete. Removing a document from the inbox does not delete any financial entries you have already approved from it.', true, 4),
  ('Payments', 'Does Hesabu automatically send an M-Pesa STK Push?', 'Not yet. You can record payments that have already been received and prepare payment requests for training. Live Safaricom STK Push and automatic callback reconciliation are not enabled.', true, 5),
  ('Subscriptions', 'What is included in Basic, Gold and Diamond?', 'Basic is KSh 199 per month, Gold is KSh 299 per month and Diamond is KSh 599 per month. Each package has different document-capture allowances, team limits and support levels. Contact Hesabu through this help centre to arrange activation during the pilot.', true, 6)
on conflict do nothing;

-- Grant the initial platform owner by natural key, not by a generated UUID.
insert into public.platform_members (user_id, role, status)
select u.id, 'admin', 'active'
from auth.users u
where lower(u.email) = lower('mwanginewton107@gmail.com')
on conflict (user_id) do update set role = 'admin', status = 'active', updated_at = now();

create trigger platform_marketers_set_updated_at
before update on public.platform_marketers
for each row execute function app_private.set_updated_at();
create trigger platform_tickets_set_updated_at
before update on public.platform_tickets
for each row execute function app_private.set_updated_at();
create trigger platform_faqs_set_updated_at
before update on public.platform_faqs
for each row execute function app_private.set_updated_at();
create trigger business_subscriptions_set_updated_at
before update on public.business_subscriptions
for each row execute function app_private.set_updated_at();


-- Resolve the existing pilot performance-advisor findings without removing useful indexes.
create index if not exists business_documents_uploaded_by_idx
  on public.business_documents(uploaded_by);
create index if not exists business_feedback_business_id_idx
  on public.business_feedback(business_id);
create index if not exists business_feedback_submitted_by_idx
  on public.business_feedback(submitted_by);

drop policy if exists business_documents_insert_uploader on public.business_documents;
create policy business_documents_insert_uploader
on public.business_documents for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and app_private.is_business_member(business_id)
  and object_path like (business_id::text || '/' || (select auth.uid())::text || '/%')
);

drop policy if exists business_feedback_insert_member on public.business_feedback;
create policy business_feedback_insert_member
on public.business_feedback for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and app_private.is_business_member(business_id)
);

commit;
