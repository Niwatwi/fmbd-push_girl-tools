alter table public.user_profiles
  add column if not exists role text;

comment on column public.user_profiles.role is
  'Explicit application-role override. NULL keeps legacy role derivation; Dev is assigned to the CONTROLLER account.';

update public.user_profiles
set role = 'Dev'
where upper(trim(username)) = 'CONTROLLER';
