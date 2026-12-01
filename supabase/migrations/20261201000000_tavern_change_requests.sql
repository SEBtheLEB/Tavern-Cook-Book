-- Game changes: the Tavern Cook Book as a change source for STL Workshop's Project Inbox.
-- See docs/game-changes.md. PREPARED ONLY: this migration has not been applied to any project.
-- Until it is, /api/changes answers 503 "Game changes are not set up yet."
--
-- Every table is reached only by the app backend (server/changeStoreSupabase.ts) with the
-- backend's own credentials. Row level security is on with no policies, and the public
-- roles are revoked, so the publishable key alone can read or write nothing here.

-- One row per change request. `document` is the whole request (stl.change-request/1);
-- the other columns are the copies the queries filter and order by.
create table if not exists public.tavern_change_requests (
  id text not null,
  project text not null,
  state text not null default 'pending',
  revision integer not null default 1,
  author_email text not null default '',
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now()),
  document jsonb not null,
  constraint tavern_change_requests_pkey primary key (id),
  constraint tavern_change_requests_state_check check (
    state in ('pending', 'accepted', 'applied', 'declined', 'conflicted', 'superseded', 'withdrawn')
  ),
  constraint tavern_change_requests_revision_check check (revision >= 1)
);

create index if not exists tavern_change_requests_project_state_idx
  on public.tavern_change_requests (project, state, created_at desc);

create index if not exists tavern_change_requests_project_created_idx
  on public.tavern_change_requests (project, created_at desc, id desc);

-- Proposed files and the catalogue's "currently in the game" files, by SHA-256.
-- Stored as base64 text: they are small icons (3 MB at most), and one row per file keeps
-- the write atomic.
create table if not exists public.tavern_change_blobs (
  project text not null,
  sha256 text not null,
  media_type text not null default 'application/octet-stream',
  bytes integer not null default 0,
  base64 text not null,
  created_by text not null default '',
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint tavern_change_blobs_pkey primary key (project, sha256),
  constraint tavern_change_blobs_sha256_check check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint tavern_change_blobs_bytes_check check (bytes >= 0 and bytes <= 3145728)
);

-- The catalogue Workshop publishes for a project (stl.change-catalogue/1): one row per project.
create table if not exists public.tavern_change_catalogues (
  project text not null,
  published_at timestamptz not null default timezone('utc'::text, now()),
  published_by text not null default '',
  document jsonb not null,
  constraint tavern_change_catalogues_pkey primary key (project)
);

-- An STL account linked to a Cook Book team member. Written by STL Launcher sign-on
-- (POST /api/session?mode=signon and mode=link); removed by an admin (DELETE ...mode=link).
create table if not exists public.tavern_account_links (
  account_id text not null,
  email text not null,
  name text not null default '',
  linked_at timestamptz not null default timezone('utc'::text, now()),
  constraint tavern_account_links_pkey primary key (account_id)
);

create index if not exists tavern_account_links_email_idx
  on public.tavern_account_links (email);

alter table public.tavern_change_requests enable row level security;
alter table public.tavern_change_blobs enable row level security;
alter table public.tavern_change_catalogues enable row level security;
alter table public.tavern_account_links enable row level security;

revoke all on table public.tavern_change_requests from anon;
revoke all on table public.tavern_change_requests from authenticated;
revoke all on table public.tavern_change_blobs from anon;
revoke all on table public.tavern_change_blobs from authenticated;
revoke all on table public.tavern_change_catalogues from anon;
revoke all on table public.tavern_change_catalogues from authenticated;
revoke all on table public.tavern_account_links from anon;
revoke all on table public.tavern_account_links from authenticated;

comment on table public.tavern_change_requests is
  'Tavern Cook Book game change requests for STL Workshop''s Project Inbox. document holds the request; state changes are conditional on revision.';

comment on column public.tavern_change_requests.revision is
  'Bumped on every state change. The backend updates with "where id = ... and revision = ..." so two decisions cannot both win.';

comment on table public.tavern_change_blobs is
  'Files proposed in change requests and files published with the catalogue, addressed by SHA-256, stored as base64.';

comment on table public.tavern_change_catalogues is
  'What the game project currently contains, as published by STL Workshop, so teammates can link changes without having the project.';

comment on table public.tavern_account_links is
  'STL account id to Cook Book team member email.';

-- ---------------------------------------------------------------------------------------
-- Shared studio backend (docs/shared-supabase.md)
--
-- When the Cook Book runs on the shared project (TAVERN_SUPABASE_SCHEMA=tavern), the tables
-- live in the `tavern` schema instead and the scoped `stl_tavern_backend` role is the only
-- one that may use them. Create them there by running the statements above with `public.`
-- replaced by `tavern.`, then run this block. Left commented out on purpose: it must not
-- run against the standalone project.
--
-- grant usage on schema tavern to stl_tavern_backend;
--
-- grant select, insert, update on table tavern.tavern_change_requests to stl_tavern_backend;
-- grant select, insert on table tavern.tavern_change_blobs to stl_tavern_backend;
-- grant select, insert, update on table tavern.tavern_change_catalogues to stl_tavern_backend;
-- grant select, insert, update, delete on table tavern.tavern_account_links to stl_tavern_backend;
--
-- alter table tavern.tavern_change_requests enable row level security;
-- alter table tavern.tavern_change_blobs enable row level security;
-- alter table tavern.tavern_change_catalogues enable row level security;
-- alter table tavern.tavern_account_links enable row level security;
--
-- create policy tavern_change_requests_backend on tavern.tavern_change_requests
--   for all to stl_tavern_backend using (true) with check (true);
-- create policy tavern_change_blobs_backend on tavern.tavern_change_blobs
--   for all to stl_tavern_backend using (true) with check (true);
-- create policy tavern_change_catalogues_backend on tavern.tavern_change_catalogues
--   for all to stl_tavern_backend using (true) with check (true);
-- create policy tavern_account_links_backend on tavern.tavern_account_links
--   for all to stl_tavern_backend using (true) with check (true);
--
-- revoke all on table tavern.tavern_change_requests from anon, authenticated;
-- revoke all on table tavern.tavern_change_blobs from anon, authenticated;
-- revoke all on table tavern.tavern_change_catalogues from anon, authenticated;
-- revoke all on table tavern.tavern_account_links from anon, authenticated;
--
-- notify pgrst, 'reload schema';
