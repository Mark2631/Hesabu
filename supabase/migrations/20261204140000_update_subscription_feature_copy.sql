-- Align the published package feature lists with the allowances enforced by the database.
begin;
update public.subscription_plans
set features = case code
  when 'basic' then '["Sales and expenses","Stock tracking","Customer and supplier balances","Basic business reports","25 document captures per month","1 team seat including owner"]'::jsonb
  when 'gold' then '["Everything in Basic","100 document captures per month","Up to 3 team seats including owner","Up to 1,000 active products","Priority support"]'::jsonb
  when 'diamond' then '["Everything in Gold","500 document captures per month","Up to 10 team seats including owner","Up to 5,000 active products","Guided onboarding"]'::jsonb
  else features
end,
updated_at = now()
where code in ('basic','gold','diamond');
commit;
