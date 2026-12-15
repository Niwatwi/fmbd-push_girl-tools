alter table public.user_profiles
  add column if not exists payroll_cycle text not null default 'STANDARD';

update public.user_profiles
   set payroll_cycle = 'LEGACY_PG_3_DAY'
 where upper(trim(coalesce(company_tag, ''))) = 'PG'
   and payroll_cycle = 'STANDARD';

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'user_profiles_payroll_cycle_check'
       and conrelid = 'public.user_profiles'::regclass
  ) then
    alter table public.user_profiles
      add constraint user_profiles_payroll_cycle_check
      check (payroll_cycle in ('STANDARD', 'LEGACY_PG_3_DAY'));
  end if;
end
$$;
