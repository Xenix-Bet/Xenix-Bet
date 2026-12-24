-- Run this in Supabase SQL Editor.

create table if not exists public.xenix_school_configs (
    school text primary key,
    logo_url text not null default '',
    logo_data text not null default '',
    title text not null default '',
    announcement text not null default '',
    updated_at timestamptz not null default now()
);

create table if not exists public.xenix_matches (
    id text primary key,
    school text not null,
    home text not null,
    away text not null,
    odds jsonb not null,
    status text not null default 'scheduled' check (status in ('scheduled', 'settled')),
    result text check (result in ('1', 'X', '2', 'void')),
    kickoff_at timestamptz not null,
    created_at timestamptz not null default now()
);

create table if not exists public.xenix_profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null unique check (username ~ '^[A-Za-z0-9_]{3,24}$'),
    university text not null,
    coins numeric not null default 5 check (coins >= 0),
    points numeric not null default 0 check (points >= 0),
    ad_rewards jsonb not null default '{"date":"","claims":0}'::jsonb,
    created_at timestamptz not null default now()
);

alter table public.xenix_profiles enable row level security;
grant select, insert, update on public.xenix_profiles to authenticated;

drop policy if exists "Users can read own profile" on public.xenix_profiles;
create policy "Users can read own profile"
    on public.xenix_profiles for select
    to authenticated
    using ((select auth.uid()) = id);

drop policy if exists "Users can create own profile" on public.xenix_profiles;
create policy "Users can create own profile"
    on public.xenix_profiles for insert
    to authenticated
    with check ((select auth.uid()) = id);

drop policy if exists "Users can update own profile" on public.xenix_profiles;
create policy "Users can update own profile"
    on public.xenix_profiles for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

create or replace function public.xenix_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.xenix_profiles (id, username, university)
    values (
        new.id,
        new.raw_user_meta_data ->> 'username',
        new.raw_user_meta_data ->> 'university'
    )
    on conflict (id) do update
    set
        username = excluded.username,
        university = excluded.university
    ;
    return new;
end;
$$;

drop trigger if exists xenix_auth_user_created on auth.users;
create trigger xenix_auth_user_created
    after insert on auth.users
    for each row execute procedure public.xenix_create_profile();

revoke all on function public.xenix_create_profile() from public, anon, authenticated;

alter table public.xenix_school_configs enable row level security;
alter table public.xenix_matches enable row level security;

drop policy if exists "Public read school configs" on public.xenix_school_configs;
create policy "Public read school configs"
    on public.xenix_school_configs for select
    to anon, authenticated
    using (true);

drop policy if exists "Public read matches" on public.xenix_matches;
create policy "Public read matches"
    on public.xenix_matches for select
    to anon, authenticated
    using (true);

-- Demo mode: allow the admin page to write fixtures and branding.
-- Replace these policies with authenticated Supabase admin rules before public launch.
drop policy if exists "Demo admin write school configs" on public.xenix_school_configs;
create policy "Demo admin write school configs"
    on public.xenix_school_configs for all
    to anon, authenticated
    using (true)
    with check (true);

drop policy if exists "Demo admin write matches" on public.xenix_matches;
create policy "Demo admin write matches"
    on public.xenix_matches for all
    to anon, authenticated
    using (true)
    with check (true);

create index if not exists xenix_matches_school_status_idx
    on public.xenix_matches (school, status);
