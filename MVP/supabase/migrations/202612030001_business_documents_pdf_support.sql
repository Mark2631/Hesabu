-- Permit PDF pages alongside photos in the private business-record inbox.
begin;

alter table public.business_documents
  drop constraint if exists business_documents_content_type_check;

alter table public.business_documents
  add constraint business_documents_content_type_check
  check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'));

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    file_size_limit = 8388608,
    public = false
where id = 'business-photos';

commit;
