-- Platform operations query/index tuning after the first live advisor pass.
begin;

create index if not exists platform_marketers_created_by_idx
  on public.platform_marketers(created_by) where created_by is not null;
create index if not exists platform_tickets_assigned_to_idx
  on public.platform_tickets(assigned_to) where assigned_to is not null;
create index if not exists platform_faqs_created_by_idx
  on public.platform_faqs(created_by) where created_by is not null;
create index if not exists business_subscriptions_activated_by_idx
  on public.business_subscriptions(activated_by) where activated_by is not null;

-- Split write permissions from read policies. This avoids redundant permissive
-- SELECT policies while keeping the same staff/admin access boundaries.
drop policy if exists platform_members_admin_manage on public.platform_members;
create policy platform_members_admin_insert on public.platform_members
  for insert to authenticated with check ((select app_private.is_platform_admin()));
create policy platform_members_admin_update on public.platform_members
  for update to authenticated using ((select app_private.is_platform_admin()))
  with check ((select app_private.is_platform_admin()));
create policy platform_members_admin_delete on public.platform_members
  for delete to authenticated using ((select app_private.is_platform_admin()));

drop policy if exists platform_marketers_admin_manage on public.platform_marketers;
create policy platform_marketers_admin_insert on public.platform_marketers
  for insert to authenticated with check ((select app_private.is_platform_admin()));
create policy platform_marketers_admin_update on public.platform_marketers
  for update to authenticated using ((select app_private.is_platform_admin()))
  with check ((select app_private.is_platform_admin()));
create policy platform_marketers_admin_delete on public.platform_marketers
  for delete to authenticated using ((select app_private.is_platform_admin()));

drop policy if exists platform_faqs_staff_manage on public.platform_faqs;
create policy platform_faqs_staff_insert on public.platform_faqs
  for insert to authenticated with check ((select app_private.is_platform_staff()));
create policy platform_faqs_staff_update on public.platform_faqs
  for update to authenticated using ((select app_private.is_platform_staff()))
  with check ((select app_private.is_platform_staff()));
create policy platform_faqs_staff_delete on public.platform_faqs
  for delete to authenticated using ((select app_private.is_platform_staff()));

drop policy if exists subscription_plans_admin_manage on public.subscription_plans;
create policy subscription_plans_admin_insert on public.subscription_plans
  for insert to authenticated with check ((select app_private.is_platform_admin()));
create policy subscription_plans_admin_update on public.subscription_plans
  for update to authenticated using ((select app_private.is_platform_admin()))
  with check ((select app_private.is_platform_admin()));
create policy subscription_plans_admin_delete on public.subscription_plans
  for delete to authenticated using ((select app_private.is_platform_admin()));

drop policy if exists business_subscriptions_staff_manage on public.business_subscriptions;
create policy business_subscriptions_admin_insert on public.business_subscriptions
  for insert to authenticated with check ((select app_private.is_platform_admin()));
create policy business_subscriptions_admin_update on public.business_subscriptions
  for update to authenticated using ((select app_private.is_platform_admin()))
  with check ((select app_private.is_platform_admin()));
create policy business_subscriptions_admin_delete on public.business_subscriptions
  for delete to authenticated using ((select app_private.is_platform_admin()));

commit;
