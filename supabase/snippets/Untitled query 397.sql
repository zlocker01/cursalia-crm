begin;

create or replace function public.is_staff()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid() and u.role in ('admin','employee')
  );
$$;

drop policy if exists "Staff can upload landing images" on storage.objects;
create policy "Staff can upload landing images"
  on storage.objects
  for insert
  with check (
    bucket_id in ('landing-images','employees-images','services','promotions','gallery','employees','landing-page')
    and auth.uid() is not null
    and public.is_staff()
  );

drop policy if exists "Staff can update landing images" on storage.objects;
create policy "Staff can update landing images"
  on storage.objects
  for update
  using (
    bucket_id in ('landing-images','employees-images','services','promotions','gallery','employees','landing-page')
    and public.is_staff()
  )
  with check (
    bucket_id in ('landing-images','employees-images','services','promotions','gallery','employees','landing-page')
    and public.is_staff()
  );

drop policy if exists "Staff can delete landing images" on storage.objects;
create policy "Staff can delete landing images"
  on storage.objects
  for delete
  using (
    bucket_id in ('landing-images','employees-images','services','promotions','gallery','employees','landing-page')
    and public.is_staff()
  );

commit;