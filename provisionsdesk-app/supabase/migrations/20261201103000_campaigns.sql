-- Kampagnenauswahl und Hauptkampagne. Im SQL-Editor einmal ausführen.
-- Idempotent: vorhandene Profile bleiben eingerichtet, neue starten im Onboarding.

begin;

alter table public.profiles add column if not exists vorname text;
alter table public.profiles add column if not exists nachname text;
alter table public.profiles add column if not exists selected_groups text[];
alter table public.profiles add column if not exists main_groups text[];
alter table public.profiles add column if not exists main_group text;
alter table public.profiles add column if not exists onboarded boolean;

update public.profiles set vorname = '' where vorname is null;
update public.profiles set nachname = '' where nachname is null;

update public.profiles
set selected_groups = array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[]
where selected_groups is null;

update public.profiles
set main_groups = array[]::text[]
where main_groups is null;

update public.profiles
set onboarded = true
where onboarded is null;

alter table public.profiles
  alter column vorname set default '',
  alter column vorname set not null,
  alter column nachname set default '',
  alter column nachname set not null,
  alter column selected_groups set default array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[],
  alter column selected_groups set not null,
  alter column main_groups set default array[]::text[],
  alter column main_groups set not null,
  alter column onboarded set default false,
  alter column onboarded set not null;

alter table public.profiles drop constraint if exists profiles_selected_groups_chk;
alter table public.profiles add constraint profiles_selected_groups_chk
  check (
    selected_groups <@ array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[]
    and cardinality(selected_groups) >= 1
  );

alter table public.profiles drop constraint if exists profiles_main_groups_chk;
alter table public.profiles add constraint profiles_main_groups_chk
  check (
    main_groups <@ array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[]
    and (main_group is null or main_group = any (array['lead', 'bestand', 'zahn_kalt', 'sterbe_kalt']::text[]))
  );

commit;
