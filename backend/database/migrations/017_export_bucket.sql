-- Private bucket for the weekly JSON export (backend/scripts/weekly-export.cjs).
-- Safe to re-run. The service role uploads; the bucket is not public.
insert into storage.buckets (id, name, public)
values ('dhenora-exports', 'dhenora-exports', false)
on conflict (id) do update set public = excluded.public;
