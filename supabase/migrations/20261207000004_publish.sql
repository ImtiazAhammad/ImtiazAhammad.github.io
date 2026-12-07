-- Publish: the admin asks GitHub to rebuild the site. The GitHub token is read from Supabase
-- Vault inside this function, so it never reaches the browser. Set it up once (SQL editor):
--   select vault.create_secret('<fine-grained token: Contents read & write>', 'github_token');
--   select vault.create_secret('ImtiazAhammad/ImtiazAhammad.github.io', 'github_repo');

create extension if not exists pg_net;

create function public.request_publish() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  token text;
  repo text;
  new_id bigint;
  req bigint;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can publish' using errcode = '42501';
  end if;

  -- One at a time: serialise concurrent clicks, then refuse a repeat within two minutes.
  perform pg_advisory_xact_lock(hashtext('public.request_publish'));
  if exists (select 1 from public.deploys where requested_at > now() - interval '2 minutes') then
    raise exception 'A publish was requested less than 2 minutes ago. Wait for it to finish.'
      using errcode = 'P0001';
  end if;

  select decrypted_secret into token from vault.decrypted_secrets where name = 'github_token';
  select decrypted_secret into repo from vault.decrypted_secrets where name = 'github_repo';
  if coalesce(token, '') = '' or coalesce(repo, '') = '' then
    raise exception 'Publishing is not set up: add github_token and github_repo to Vault.'
      using errcode = 'P0001';
  end if;

  insert into public.deploys (requested_by) values (auth.uid()) returning id into new_id;

  req := net.http_post(
    url := 'https://api.github.com/repos/' || repo || '/dispatches',
    body := jsonb_build_object(
      'event_type', 'publish',
      'client_payload', jsonb_build_object('deploy_id', new_id)
    ),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'portfolio-cms',
      'Content-Type', 'application/json'
    )
  );
  update public.deploys set request_id = req where id = new_id;
  return new_id;
end
$$;

-- GitHub's answer to a publish request (pg_net keeps responses for a few hours). 204 means the
-- rebuild was accepted; null means no answer yet.
create function public.publish_dispatch_result(deploy_id bigint)
returns table (status_code int, error_msg text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can read publish results' using errcode = '42501';
  end if;
  return query
    select r.status_code, r.error_msg
    from public.deploys d
    join net._http_response r on r.id = d.request_id
    where d.id = deploy_id;
end
$$;

revoke execute on function public.request_publish() from public, anon;
revoke execute on function public.publish_dispatch_result(bigint) from public, anon;
grant execute on function public.request_publish() to authenticated;
grant execute on function public.publish_dispatch_result(bigint) to authenticated;
