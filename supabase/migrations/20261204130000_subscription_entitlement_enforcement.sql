-- Enforce package allowances on product, team and document write paths.
begin;

create or replace function app_private.business_plan_limits(p_business_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limits jsonb;
begin
  select sp.limits into v_limits
  from public.business_subscriptions bs
  join public.subscription_plans sp on sp.code = bs.plan_code and sp.active = true
  where bs.business_id = p_business_id
    and bs.status in ('active', 'pilot', 'trialing')
    and (bs.current_period_end is null or bs.current_period_end > now())
  limit 1;

  if v_limits is null then
    select limits into v_limits
    from public.subscription_plans
    where code = 'basic' and active = true;
  end if;

  return coalesce(v_limits, '{"team_members":1,"monthly_documents":25,"products":100}'::jsonb);
end;
$$;

create or replace function app_private.get_business_entitlements(p_business_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limits jsonb;
  v_plan_code text := 'basic';
  v_plan_name text := 'Basic';
  v_plan_price integer := 199;
  v_status text := 'pilot';
  v_products integer := 0;
  v_team integer := 0;
  v_documents integer := 0;
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi';
begin
  if not app_private.is_business_member(p_business_id) then
    raise exception 'You do not have access to this business' using errcode = '42501';
  end if;

  select bs.plan_code, bs.status, sp.name, sp.monthly_price_kes
  into v_plan_code, v_status, v_plan_name, v_plan_price
  from public.business_subscriptions bs
  join public.subscription_plans sp on sp.code = bs.plan_code and sp.active = true
  where bs.business_id = p_business_id
    and bs.status in ('active', 'pilot', 'trialing')
    and (bs.current_period_end is null or bs.current_period_end > now())
  limit 1;

  if v_plan_code is null then
    v_plan_code := 'basic';
    v_plan_name := 'Basic';
    v_plan_price := 199;
    v_status := 'pilot';
  end if;

  v_limits := app_private.business_plan_limits(p_business_id);

  select count(*)::integer into v_products
  from public.products p
  where p.business_id = p_business_id and p.is_active = true;

  select (
    (select count(*) from public.business_members bm
      where bm.business_id = p_business_id and bm.status = 'active')
    +
    (select count(*) from public.business_invitations bi
      where bi.business_id = p_business_id and bi.accepted_at is null
        and bi.revoked_at is null and bi.expires_at > now())
  )::integer into v_team;

  select count(*)::integer into v_documents
  from public.business_documents d
  where d.business_id = p_business_id and d.created_at >= v_month_start;

  return jsonb_build_object(
    'plan_code', v_plan_code,
    'plan_name', v_plan_name,
    'monthly_price_kes', v_plan_price,
    'status', v_status,
    'limits', v_limits,
    'usage', jsonb_build_object(
      'products', v_products,
      'team_members', v_team,
      'monthly_documents', v_documents
    ),
    'can_add_product', v_products < coalesce((v_limits ->> 'products')::integer, 100),
    'can_invite_member', v_team < coalesce((v_limits ->> 'team_members')::integer, 1),
    'can_upload_document', v_documents < coalesce((v_limits ->> 'monthly_documents')::integer, 25)
  );
end;
$$;

create or replace function public.get_business_entitlements(p_business_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$ select app_private.get_business_entitlements(p_business_id); $$;

revoke all on function app_private.business_plan_limits(uuid) from public, anon, authenticated;
revoke all on function app_private.get_business_entitlements(uuid) from public, anon;
grant execute on function app_private.get_business_entitlements(uuid) to authenticated;
revoke all on function public.get_business_entitlements(uuid) from public, anon;
grant execute on function public.get_business_entitlements(uuid) to authenticated;

create or replace function app_private.enforce_product_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  if new.is_active is distinct from false then
    v_limit := coalesce((app_private.business_plan_limits(new.business_id) ->> 'products')::integer, 100);
    select count(*)::integer into v_count
    from public.products p
    where p.business_id = new.business_id and p.is_active = true
      and p.id is distinct from new.id;
    if v_count >= v_limit then
      raise exception 'Your current package allows % active products. Upgrade your package to add more.', v_limit
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create or replace function app_private.enforce_business_invitation_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  v_limit := coalesce((app_private.business_plan_limits(new.business_id) ->> 'team_members')::integer, 1);
  select (
    (select count(*) from public.business_members bm
      where bm.business_id = new.business_id and bm.status = 'active')
    +
    (select count(*) from public.business_invitations bi
      where bi.business_id = new.business_id and bi.accepted_at is null
        and bi.revoked_at is null and bi.expires_at > now())
  )::integer into v_count;
  if v_count >= v_limit then
    raise exception 'Your current package allows % team seats, including the owner. Upgrade your package to invite another member.', v_limit
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function app_private.enforce_business_member_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
  v_should_check boolean := false;
begin
  if new.role <> 'owner' and new.status = 'active' then
    if tg_op = 'INSERT' then
      v_should_check := true;
    else
      v_should_check := old.status is distinct from 'active';
    end if;
  end if;

  if v_should_check then
    v_limit := coalesce((app_private.business_plan_limits(new.business_id) ->> 'team_members')::integer, 1);
    select count(*)::integer into v_count
    from public.business_members bm
    where bm.business_id = new.business_id and bm.status = 'active'
      and bm.user_id is distinct from new.user_id;
    if v_count >= v_limit then
      raise exception 'Your current package allows % team seats, including the owner. Upgrade your package to activate another member.', v_limit
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create or replace function app_private.enforce_document_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
  v_month_start timestamptz := date_trunc('month', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi';
begin
  v_limit := coalesce((app_private.business_plan_limits(new.business_id) ->> 'monthly_documents')::integer, 25);
  select count(*)::integer into v_count
  from public.business_documents d
  where d.business_id = new.business_id and d.created_at >= v_month_start;
  if v_count >= v_limit then
    raise exception 'Your current package includes % document captures per month. Upgrade your package to continue.', v_limit
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists products_enforce_plan_limit on public.products;
create trigger products_enforce_plan_limit
before insert or update of is_active on public.products
for each row execute function app_private.enforce_product_plan_limit();

drop trigger if exists business_invitations_enforce_plan_limit on public.business_invitations;
create trigger business_invitations_enforce_plan_limit
before insert on public.business_invitations
for each row execute function app_private.enforce_business_invitation_plan_limit();

drop trigger if exists business_members_enforce_plan_limit on public.business_members;
create trigger business_members_enforce_plan_limit
before insert or update of status on public.business_members
for each row execute function app_private.enforce_business_member_plan_limit();

drop trigger if exists business_documents_enforce_plan_limit on public.business_documents;
create trigger business_documents_enforce_plan_limit
before insert on public.business_documents
for each row execute function app_private.enforce_document_plan_limit();

commit;
