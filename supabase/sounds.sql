-- Soundscapes: the dashboard streams the recordings in the private `Sounds` bucket.
-- Signed-in users may read (and so sign links to) files there; nothing else changes it
-- from the app. Files are uploaded by hand in the Supabase dashboard.
insert into storage.buckets (id, name, public)
values ('Sounds', 'Sounds', false)
on conflict (id) do nothing;

drop policy if exists "sounds read" on storage.objects;
create policy "sounds read" on storage.objects
  for select to authenticated
  using (bucket_id = 'Sounds');
