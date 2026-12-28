alter table public.leads
  add column if not exists phone_country_codes text[] not null default '{}',
  add column if not exists country text,
  add column if not exists country_code text,
  add column if not exists state text,
  add column if not exists city text,
  add column if not exists location_verification text not null default 'unverified',
  add column if not exists location_data jsonb not null default '{"addresses":[]}'::jsonb;

update public.leads
set status = 'review'
where status in ('candidate', 'qualified')
  and location_verification <> 'verified';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'leads_location_verification_valid'
      and conrelid = 'public.leads'::regclass
  ) then
    alter table public.leads
      add constraint leads_location_verification_valid
      check (location_verification in ('verified', 'unverified'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'leads_candidate_qualified_require_verified_location'
      and conrelid = 'public.leads'::regclass
  ) then
    alter table public.leads
      add constraint leads_candidate_qualified_require_verified_location
      check (status not in ('candidate', 'qualified') or location_verification = 'verified');
  end if;
end
$$;
