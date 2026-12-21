-- Spotbook · esquema de Supabase
-- Pégalo entero en el panel de Supabase → SQL Editor → New query → Run.
-- Se puede ejecutar más de una vez sin romper nada.

-- 1. Tabla de avistamientos ---------------------------------------------------
create table if not exists public.cars (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  brand       text not null check (char_length(brand) between 1 and 80),
  model       text check (char_length(model) <= 120),
  cv          integer check (cv between 0 and 5000),
  spotted_on  date,
  place       text check (char_length(place) <= 200),
  lat         double precision check (lat between -90 and 90),
  lon         double precision check (lon between -180 and 180),
  units       integer check (units >= 1),
  special     boolean not null default false,
  classic     boolean not null default false,
  score       integer check (score between 0 and 100),
  notes       text check (char_length(notes) <= 2000),
  photos      text[] not null default '{}',   -- rutas dentro del bucket "photos"
  cover       text,                            -- ruta de la foto de portada
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists cars_user_idx on public.cars (user_id);

-- updated_at automático
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists cars_touch on public.cars;
create trigger cars_touch before update on public.cars
for each row execute function public.touch_updated_at();

-- 2. Seguridad por filas: cada usuario solo ve y toca sus coches ---------------
alter table public.cars enable row level security;

drop policy if exists "cars_select_own" on public.cars;
drop policy if exists "cars_insert_own" on public.cars;
drop policy if exists "cars_update_own" on public.cars;
drop policy if exists "cars_delete_own" on public.cars;

create policy "cars_select_own" on public.cars for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "cars_insert_own" on public.cars for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "cars_update_own" on public.cars for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "cars_delete_own" on public.cars for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Bucket privado de fotos (máx. 10 MB por archivo, solo imágenes) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Cada usuario solo puede leer/escribir dentro de su carpeta: photos/<su id>/...
drop policy if exists "photos_select_own" on storage.objects;
drop policy if exists "photos_insert_own" on storage.objects;
drop policy if exists "photos_update_own" on storage.objects;
drop policy if exists "photos_delete_own" on storage.objects;

create policy "photos_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
