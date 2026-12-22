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

-- 2. Seguridad por filas: cada usuario solo ve y toca sus coches (los amigos, ver 6)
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

-- 4. Perfiles: nombre de usuario con el que te encuentran tus amigos ------------
-- Solo ves tu perfil y el de quienes tienen una solicitud o amistad contigo; para
-- buscar a alguien hay que escribir su nombre exacto (find_profile), así nadie puede
-- listar a todos los usuarios.
create table if not exists public.profiles (
  id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  created_at  timestamptz not null default now()
);

-- 5. Amistades: una fila por pareja; 'pending' hasta que el invitado acepta -----
create table if not exists public.friendships (
  id          uuid primary key default gen_random_uuid(),
  requester   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  addressee   uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
create index if not exists friendships_addressee_idx on public.friendships (addressee);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;

drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or exists (
    select 1 from public.friendships f
    where (f.requester = (select auth.uid()) and f.addressee = profiles.id)
       or (f.addressee = (select auth.uid()) and f.requester = profiles.id)));
create policy "profiles_insert_own" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Se envía, se ve y se borra (rechazar, cancelar o dejar de ser amigos) con políticas;
-- aceptar solo se puede con accept_friend, para que nadie cambie a quién apunta la fila.
drop policy if exists "friendships_select" on public.friendships;
drop policy if exists "friendships_insert" on public.friendships;
drop policy if exists "friendships_delete" on public.friendships;
create policy "friendships_select" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy "friendships_insert" on public.friendships for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');
create policy "friendships_delete" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

create or replace function public.find_profile(name text)
returns table (id uuid, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username from public.profiles p where p.username = lower(trim(name));
$$;

create or replace function public.accept_friend(req uuid) returns void
language sql security definer set search_path = '' as $$
  update public.friendships set status = 'accepted'
  where id = req and addressee = (select auth.uid()) and status = 'pending';
$$;

-- ¿Es "other" (id en texto) amigo aceptado del usuario actual?
create or replace function public.is_friend(other text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = (select auth.uid()) and f.addressee::text = other)
        or (f.addressee = (select auth.uid()) and f.requester::text = other)));
$$;

revoke execute on function public.find_profile(text) from public, anon;
revoke execute on function public.accept_friend(uuid) from public, anon;
revoke execute on function public.is_friend(text) from public, anon;
grant execute on function public.find_profile(text) to authenticated;
grant execute on function public.accept_friend(uuid) to authenticated;
grant execute on function public.is_friend(text) to authenticated;

-- 6. Los amigos pueden VER (no tocar) tus coches y tus fotos ----------------------
-- Sin coordenadas GPS: los amigos no leen la tabla cars directamente, sino con
-- friend_cars, que no devuelve lat/lon y oculta el lugar si es solo un par de coordenadas.
drop policy if exists "cars_select_friends" on public.cars;

drop function if exists public.friend_cars(uuid);
create function public.friend_cars(friend uuid)
returns table (id uuid, user_id uuid, brand text, model text, cv integer, spotted_on date, place text,
               units integer, special boolean, classic boolean, score integer, notes text,
               photos text[], cover text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.user_id, c.brand, c.model, c.cv, c.spotted_on,
         case when c.place ~ '^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$' then null else c.place end,
         c.units, c.special, c.classic, c.score, c.notes, c.photos, c.cover, c.created_at
  from public.cars c
  where c.user_id = friend and public.is_friend(friend::text)
  order by c.created_at desc;
$$;
revoke execute on function public.friend_cars(uuid) from public, anon;
grant execute on function public.friend_cars(uuid) to authenticated;

drop policy if exists "photos_select_friends" on storage.objects;
create policy "photos_select_friends" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_friend((storage.foldername(name))[1]));
