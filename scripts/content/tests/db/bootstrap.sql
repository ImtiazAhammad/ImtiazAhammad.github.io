-- Minimal stand-ins for the parts of Supabase the migrations rely on: API roles, auth.uid(),
-- Storage tables, Vault and pg_net. Applied before the migrations on a throwaway cluster.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator noinherit login;
grant anon, authenticated, service_role to authenticator;

create schema auth;
create table auth.users (id uuid primary key, email text unique);
-- Same definition as Supabase's: PostgREST sets request.jwt.claims; older code paths set the
-- single claim.
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant all on auth.users to service_role;

-- Storage: buckets and objects with row-level security on objects, and the broad grants Supabase
-- gives the API roles (policies decide what is allowed).
create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  created_at timestamptz not null default now(),
  metadata jsonb,
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

-- Vault: a plain table behind the same view name the real Vault exposes.
create schema vault;
create table vault.secrets (name text primary key, secret text not null);
create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;

-- pg_net: http_post records the call instead of sending it; responses are inserted by tests.
create schema net;
create table net.calls (
  id bigint generated always as identity primary key,
  url text, body jsonb, headers jsonb
);
create table net._http_response (id bigint primary key, status_code int, error_msg text);
create function net.http_post(
  url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000
) returns bigint language sql as $$
  insert into net.calls (url, body, headers) values (url, body, headers) returning id
$$;
