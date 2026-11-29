// Preview mode builds the real database in the browser: these are the migrations in
// supabase/, in the order supabase/README.md applies them. Add new migrations here too.
export const MIGRATIONS = [
  "schema", "project-collaboration", "project-people", "trash", "opportunity-reset",
  "opportunity-search-v2", "opportunity-search-v3", "institution-facts", "opportunity-deadline-reminders",
  "publication-notes", "workspace-extension", "finance-accounts", "emi-statements-habit-carry",
  "card-spending-habit-periods-reminders", "agenda-recurring-followups", "emi-schedule", "friend-spending",
  "resumes", "trash-workspace", "savings-accounts", "experiments", "planning", "alerts", "thesis-outline",
  "friend-card-payments", "loan-amounts", "website", "cross-links", "project-close", "publication-published",
  "publication-submissions", "library", "bench", "sounds",
] as const;

/** The one signed-in user in preview mode. */
export const PREVIEW_USER_ID = "11111111-1111-1111-1111-111111111111";

/** What Supabase provides around the migrations: roles, auth.uid() and the storage schema
 *  (the same stand-ins the database tests use). */
export const SCAFFOLD = `
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select 'authenticated'$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
grant usage on schema auth to authenticated, anon;
create schema storage;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
insert into auth.users values('${PREVIEW_USER_ID}', 'preview@workspace.local');
`;

/** Supabase's default grants, which a bare Postgres lacks. */
export const GRANTS = `
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
`;

/** Migrations assume Supabase already has pgcrypto. */
export const prepare = (sql: string) => sql.replace("create extension if not exists pgcrypto;", "");

/** Act as the preview user from here on, under the same row-level security as the live app. */
export const SIGN_IN = `select set_config('request.jwt.claim.sub','${PREVIEW_USER_ID}',false); set role authenticated;`;
