-- Keep the operations dashboard and business directory aligned with default Basic pilot access.
begin;

create index if not exists business_members_active_seats_idx
  on public.business_members(business_id) where status = 'active';
create index if not exists business_invitations_pending_seats_idx
  on public.business_invitations(business_id, expires_at)
  where accepted_at is null and revoked_at is null;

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
      + (select count(*) from public.businesses b where not exists (
          select 1 from public.business_subscriptions bs where bs.business_id = b.id
        ))
    ),
    'pending_subscriptions', (select count(*) from public.business_subscriptions where status = 'pending'),
    'open_tickets', (select count(*) from public.platform_tickets where status in ('new', 'open', 'waiting_customer')),
    'active_marketers', (select count(*) from public.platform_marketers where status = 'active')
  ) else '{}'::jsonb end;
$$;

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
    coalesce(s.plan_code, 'basic'),
    coalesce(s.status, 'pilot'),
    s.payment_reference, s.current_period_start, s.current_period_end
  from public.businesses b
  left join public.profiles p on p.id = b.owner_id
  left join auth.users u on u.id = b.owner_id
  left join public.business_subscriptions s on s.business_id = b.id
  where app_private.is_platform_staff()
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

commit;
