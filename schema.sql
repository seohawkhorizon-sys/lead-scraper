create table if not exists public.leads (
 url text primary key, platform text not null, name text, emails text[] default '{}', phones text[] default '{}', socials text[] default '{}', status text not null default 'review', reason text, outreach text default 'new', updated_at timestamptz default now()
);
alter table public.leads enable row level security;
