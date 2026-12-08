-- Who can do what. Visitors (anon) and the build read only visible content; only a signed-in
-- admin (public.admins) writes. Grants are explicit because newer Supabase projects do not grant
-- new tables to the API roles by default.

alter table public.admins        enable row level security;
alter table public.sections      enable row level security;
alter table public.stats         enable row level security;
alter table public.projects      enable row level security;
alter table public.experiences   enable row level security;
alter table public.testimonials  enable row level security;
alter table public.skill_groups  enable row level security;
alter table public.skills        enable row level security;
alter table public.deploys       enable row level security;
alter table public.content_state enable row level security;

-- ---------------------------------------------------------------- reads
create policy "sections are public" on public.sections
  for select to anon, authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array['stats', 'projects', 'experiences', 'testimonials',
                           'skill_groups', 'skills'] loop
    execute format('create policy "visible rows are public, admins see all" on public.%I
                    for select to anon, authenticated
                    using (visible or (select public.is_admin()))', t);
  end loop;
end
$$;

-- A signed-in user may see whether they are an admin, and nothing else in the table.
create policy "users see their own admin row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

create policy "admins read deploys" on public.deploys
  for select to authenticated using ((select public.is_admin()));
create policy "admins read content state" on public.content_state
  for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------- writes (admins only)
do $$
declare t text;
begin
  foreach t in array array['sections', 'stats', 'projects', 'experiences', 'testimonials',
                           'skill_groups', 'skills'] loop
    execute format('create policy "admins insert" on public.%I for insert to authenticated
                    with check ((select public.is_admin()))', t);
    execute format('create policy "admins update" on public.%I for update to authenticated
                    using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('create policy "admins delete" on public.%I for delete to authenticated
                    using ((select public.is_admin()))', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- grants
revoke all on public.admins, public.sections, public.stats, public.projects, public.experiences,
              public.testimonials, public.skill_groups, public.skills, public.deploys,
              public.content_state
  from anon, authenticated;

grant select on public.sections, public.stats, public.projects, public.experiences,
                public.testimonials, public.skill_groups, public.skills
  to anon, authenticated;
grant insert, update, delete on public.sections, public.stats, public.projects,
                                public.experiences, public.testimonials, public.skill_groups,
                                public.skills
  to authenticated;
grant select on public.admins, public.deploys, public.content_state to authenticated;

-- The build scripts (seed, deploy status) use the service role, which bypasses RLS.
grant all on public.admins, public.sections, public.stats, public.projects, public.experiences,
             public.testimonials, public.skill_groups, public.skills, public.deploys,
             public.content_state
  to service_role;
grant usage, select on all sequences in schema public to service_role;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
revoke execute on function public.touch_content_state() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
