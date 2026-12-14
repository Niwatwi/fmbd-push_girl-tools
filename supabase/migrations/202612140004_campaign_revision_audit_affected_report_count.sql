alter table public.campaign_revision_audit
  add column if not exists affected_report_count integer not null default 0;
