create table if not exists public.leads (
  url text primary key,
  platform text not null,
  name text,
  emails text[] default '{}',
  phones text[] default '{}',
  phone_country_codes text[] not null default '{}',
  socials text[] default '{}',
  country text,
  country_code text,
  state text,
  city text,
  location_verification text not null default 'unverified'
    check (location_verification in ('verified', 'unverified')),
  location_data jsonb not null default '{"addresses":[]}'::jsonb,
  status text not null default 'review'
    check (status not in ('candidate', 'qualified') or location_verification = 'verified'),
  reason text,
  outreach text default 'new',
  updated_at timestamptz default now()
);

alter table public.leads enable row level security;
