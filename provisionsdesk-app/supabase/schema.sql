-- Provisionsdesk: Profil, Verträge, Tageswerte, Krankheitsstunden.
-- Im SQL-Editor des Supabase-Projekts einmal ausführen.
-- Jede Zeile gehört auth.uid(). anon hat keinen Tabellenzugriff.

begin;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  vorname text not null default '',
  nachname text not null default '',
  stundenlohn numeric not null default 13.90 check (stundenlohn >= 0),
  ziel_stunden_woche numeric not null default 35 check (ziel_stunden_woche >= 0),
  ziel_stunden_monat numeric not null default 140 check (ziel_stunden_monat >= 0),
  selected_groups text[] not null default array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[],
  main_groups text[] not null default array[]::text[],
  main_group text,
  onboarded boolean not null default false,
  username text,
  is_admin boolean not null default false,
  must_change_password boolean not null default false,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datum date not null,
  gruppe text not null check (gruppe in ('lead', 'bestand', 'zahn_kalt', 'sterbe_kalt')),
  typ text not null check (typ in ('lead', 'treue', 'cross_sell', 'kalt')),
  sparte text check (sparte in ('sterbe', 'unfall')),
  kampagne text not null default '',
  monatsbeitrag numeric(12, 2) not null default 0 check (monatsbeitrag >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contracts_shape_chk check (
    (gruppe = 'lead' and typ = 'lead' and sparte is null)
    or (gruppe = 'bestand' and typ = 'cross_sell' and sparte is null)
    or (gruppe = 'bestand' and typ = 'treue' and sparte in ('sterbe', 'unfall'))
    or (gruppe in ('zahn_kalt', 'sterbe_kalt') and typ = 'kalt' and sparte is null)
  )
);

create table if not exists public.daily_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datum date not null,
  gruppe text not null check (gruppe in ('lead', 'bestand', 'zahn_kalt', 'sterbe_kalt')),
  nettos integer not null default 0 check (nettos >= 0),
  stunden numeric(8, 2) not null default 0 check (stunden >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_entries_user_day_group unique (user_id, datum, gruppe)
);

create table if not exists public.sick_hours (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  datum date not null,
  stunden numeric(8, 2) not null default 0 check (stunden >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sick_hours_user_day unique (user_id, datum)
);

create unique index if not exists profiles_username_key
  on public.profiles (lower(username))
  where username is not null;

create index if not exists contracts_user_datum_idx on public.contracts (user_id, datum);
create index if not exists daily_entries_user_datum_idx on public.daily_entries (user_id, datum);
create index if not exists sick_hours_user_datum_idx on public.sick_hours (user_id, datum);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists contracts_updated_at on public.contracts;
create trigger contracts_updated_at before update on public.contracts
for each row execute function public.set_updated_at();

drop trigger if exists daily_entries_updated_at on public.daily_entries;
create trigger daily_entries_updated_at before update on public.daily_entries
for each row execute function public.set_updated_at();

drop trigger if exists sick_hours_updated_at on public.sick_hours;
create trigger sick_hours_updated_at before update on public.sick_hours
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mail text := lower(coalesce(new.email, ''));
  name text := null;
begin
  if tg_op is distinct from 'INSERT' then
    raise exception 'not allowed';
  end if;
  if mail like '%@provisionsdesk.app' then
    name := split_part(mail, '@', 1);
  end if;
  insert into public.profiles (id, username, is_admin)
  values (
    new.id,
    name,
    mail in (
      'raheem@provisionsdesk.app',
      'raheem.kosoko@provisionsdesk.app',
      'raheemkosoko@provisionsdesk.app'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke all on function public.handle_new_user() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.handle_new_user() to supabase_auth_admin;
  end if;
end $$;

alter table public.profiles enable row level security;
alter table public.contracts enable row level security;
alter table public.daily_entries enable row level security;
alter table public.sick_hours enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy profiles_update on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists contracts_select on public.contracts;
drop policy if exists contracts_insert on public.contracts;
drop policy if exists contracts_update on public.contracts;
drop policy if exists contracts_delete on public.contracts;
create policy contracts_select on public.contracts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy contracts_insert on public.contracts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy contracts_update on public.contracts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy contracts_delete on public.contracts for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists daily_entries_select on public.daily_entries;
drop policy if exists daily_entries_insert on public.daily_entries;
drop policy if exists daily_entries_update on public.daily_entries;
drop policy if exists daily_entries_delete on public.daily_entries;
create policy daily_entries_select on public.daily_entries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy daily_entries_insert on public.daily_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy daily_entries_update on public.daily_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy daily_entries_delete on public.daily_entries for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists sick_hours_select on public.sick_hours;
drop policy if exists sick_hours_insert on public.sick_hours;
drop policy if exists sick_hours_update on public.sick_hours;
drop policy if exists sick_hours_delete on public.sick_hours;
create policy sick_hours_select on public.sick_hours for select to authenticated
  using ((select auth.uid()) = user_id);
create policy sick_hours_insert on public.sick_hours for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy sick_hours_update on public.sick_hours for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy sick_hours_delete on public.sick_hours for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.freeze_profile_flags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt()->>'role', '') is distinct from 'service_role' then
    new.is_admin := old.is_admin;
    new.username := old.username;
    if old.must_change_password = false then
      new.must_change_password := false;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.freeze_profile_flags() from public, anon, authenticated;

drop trigger if exists profiles_freeze_flags on public.profiles;
create trigger profiles_freeze_flags
  before update on public.profiles
  for each row execute function public.freeze_profile_flags();

create or replace function public.clear_password_prompt()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not allowed';
  end if;
  update public.profiles
  set must_change_password = false
  where id = auth.uid();
  delete from public.issued_passwords where user_id = auth.uid();
end;
$$;

revoke all on function public.clear_password_prompt() from public, anon;
grant execute on function public.clear_password_prompt() to authenticated;

revoke all on public.profiles, public.contracts, public.daily_entries, public.sick_hours from public, anon;
grant select on public.profiles to authenticated;
grant insert (
  id, display_name, vorname, nachname, stundenlohn,
  ziel_stunden_woche, ziel_stunden_monat,
  selected_groups, main_groups, main_group, onboarded
) on public.profiles to authenticated;
grant update (
  display_name, vorname, nachname, stundenlohn,
  ziel_stunden_woche, ziel_stunden_monat,
  selected_groups, main_groups, main_group, onboarded
) on public.profiles to authenticated;
grant select, insert, update, delete on public.contracts to authenticated;
grant select, insert, update, delete on public.daily_entries to authenticated;
grant select, insert, update, delete on public.sick_hours to authenticated;

create table if not exists public.issued_passwords (
  user_id uuid primary key references auth.users (id) on delete cascade,
  password text not null,
  created_at timestamptz not null default now()
);

alter table public.issued_passwords enable row level security;

drop policy if exists issued_passwords_admin_read on public.issued_passwords;
create policy issued_passwords_admin_read on public.issued_passwords
  for select to authenticated
  using (
    exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and is_admin
    )
  );

revoke all on public.issued_passwords from public, anon, authenticated;
grant select on public.issued_passwords to authenticated;

create or replace function public.touch_presence()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not allowed';
  end if;
  update public.profiles
  set last_seen_at = now()
  where id = auth.uid();
end;
$$;

revoke all on function public.touch_presence() from public, anon;
grant execute on function public.touch_presence() to authenticated;

commit;
