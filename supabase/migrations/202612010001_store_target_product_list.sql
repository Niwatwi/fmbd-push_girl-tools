alter table public.store_targets
  add column if not exists product_targets jsonb not null default '[]'::jsonb;