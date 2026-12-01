-- Zugänge: Benutzername, Admin-Flag, Passwortwechsel. Idempotent.
-- Verträge bleiben pro Person unsichtbar. is_admin setzt nur die Datenbank, nicht der Client.

begin;

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists is_admin boolean;
alter table public.profiles add column if not exists must_change_password boolean;

update public.profiles set is_admin = false where is_admin is null;
update public.profiles set must_change_password = false where must_change_password is null;

alter table public.profiles alter column is_admin set default false;
alter table public.profiles alter column is_admin set not null;
alter table public.profiles alter column must_change_password set default false;
alter table public.profiles alter column must_change_password set not null;

create unique index if not exists profiles_username_key
  on public.profiles (lower(username))
  where username is not null;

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

revoke all on function public.handle_new_user() from public, anon, authenticated;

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
end;
$$;

revoke all on function public.clear_password_prompt() from public, anon;
grant execute on function public.clear_password_prompt() to authenticated;

revoke insert, update on public.profiles from authenticated;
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

update public.profiles as p
set is_admin = true
from auth.users as u
where p.id = u.id
  and lower(u.email) in (
    'raheem@provisionsdesk.app',
    'raheem.kosoko@provisionsdesk.app',
    'raheemkosoko@provisionsdesk.app'
  );

commit;
