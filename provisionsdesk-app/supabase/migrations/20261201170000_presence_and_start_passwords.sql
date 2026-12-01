-- Anwesenheit und einmalig sichtbares Startpasswort. Idempotent.
-- issued_passwords liest nur ein Admin. Schreiben tut die Edge Function.
-- Das eigene gesetzte Passwort steht hier nie.

begin;

alter table public.profiles add column if not exists last_seen_at timestamptz;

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
