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
