-- Private photo inbox for real business records.
-- Apply only after reviewing the target Hesabu database and confirming its existing
-- app_private membership helpers. This migration does not enable AI processing.

begin;

create table if not exists public.business_documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  object_path text not null unique,
  file_name text not null,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 8388608),
  document_type text not null default 'other'
    check (document_type in ('sales_record', 'expense_receipt', 'supplier_invoice', 'other')),
  note text,
  processing_status text not null default 'awaiting_review'
    check (processing_status in ('awaiting_review', 'reviewed', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists business_documents_business_created_idx
  on public.business_documents (business_id, created_at desc);

alter table public.business_documents enable row level security;

drop policy if exists business_documents_select_member on public.business_documents;
create policy business_documents_select_member
  on public.business_documents for select to authenticated
  using (app_private.is_business_member(business_id));

drop policy if exists business_documents_insert_uploader on public.business_documents;
create policy business_documents_insert_uploader
  on public.business_documents for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and app_private.is_business_member(business_id)
    and object_path like business_id::text || '/' || auth.uid()::text || '/%'
  );

drop policy if exists business_documents_update_owner_manager on public.business_documents;
create policy business_documents_update_owner_manager
  on public.business_documents for update to authenticated
  using (app_private.has_business_role(business_id, array['owner', 'manager']))
  with check (app_private.has_business_role(business_id, array['owner', 'manager']));

grant select, insert on public.business_documents to authenticated;
grant update (processing_status) on public.business_documents to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('business-photos', 'business-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 8388608,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists business_photos_select_member on storage.objects;
create policy business_photos_select_member
  on storage.objects for select to authenticated
  using (
    bucket_id = 'business-photos'
    and app_private.is_business_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists business_photos_insert_uploader on storage.objects;
create policy business_photos_insert_uploader
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'business-photos'
    and app_private.is_business_member(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists business_photos_delete_uploader_or_manager on storage.objects;
create policy business_photos_delete_uploader_or_manager
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'business-photos'
    and (
      (
        app_private.is_business_member(((storage.foldername(name))[1])::uuid)
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or app_private.has_business_role(((storage.foldername(name))[1])::uuid, array['owner', 'manager'])
    )
  );


create table if not exists public.business_feedback (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  category text not null check (category in ('something_broke', 'hard_to_use', 'missing_feature', 'other')),
  message text not null check (length(trim(message)) between 8 and 1200),
  created_at timestamptz not null default now()
);

create index if not exists business_feedback_created_idx
  on public.business_feedback (created_at desc);

alter table public.business_feedback enable row level security;

drop policy if exists business_feedback_insert_member on public.business_feedback;
create policy business_feedback_insert_member
  on public.business_feedback for insert to authenticated
  with check (
    submitted_by = auth.uid()
    and app_private.is_business_member(business_id)
  );

revoke all on public.business_feedback from anon, public;
grant insert on public.business_feedback to authenticated;


alter table public.business_documents
  add column if not exists extraction_status text not null default 'not_started'
    check (extraction_status in ('not_started', 'processing', 'ready', 'failed')),
  add column if not exists extraction_attempts integer not null default 0
    check (extraction_attempts >= 0 and extraction_attempts <= 5),
  add column if not exists extraction_started_at timestamptz,
  add column if not exists extracted_at timestamptz,
  add column if not exists extraction_error text,
  add column if not exists extracted_data jsonb;

comment on column public.business_documents.extracted_data is
  'AI-generated suggestions from the source image. Never posted automatically to the business ledger.';

commit;
