-- Portfolio content. Single blocks live in `sections` (one jsonb document per key, in the same
-- camelCase shape as content/site.json); repeatable items get a table each, with `visible` and
-- `sort_order` so the admin can hide and reorder them.

create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end
$$;

-- ---------------------------------------------------------------- admins
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- True when the caller is a signed-in admin. security definer so policies can consult `admins`
-- without the caller being able to read it.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------- single blocks
create table public.sections (
  key text primary key check (key in (
    'profile', 'hero', 'whatIDo', 'projectsIntro', 'aboutMe', 'skillsIntro',
    'experienceIntro', 'testimonialsIntro', 'footer'
  )),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- lists
create table public.stats (
  id uuid primary key default gen_random_uuid(),
  visible boolean not null default true,
  sort_order int not null default 0,
  label text not null check (btrim(label) <> ''),
  value numeric not null check (value >= 0),
  suffix text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  visible boolean not null default true,
  sort_order int not null default 0,
  year text not null default '',
  title text not null check (btrim(title) <> ''),
  description text not null check (btrim(description) <> ''),
  tags text[] not null default '{}',
  image text not null default '',
  accent text not null default '#0281e0' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  link text not null default '',
  link_label text not null default 'View Project',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.experiences (
  id uuid primary key default gen_random_uuid(),
  visible boolean not null default true,
  sort_order int not null default 0,
  period text not null check (btrim(period) <> ''),
  role text not null check (btrim(role) <> ''),
  company text not null check (btrim(company) <> ''),
  location text not null default '',
  tag_color text not null default 'blue' check (tag_color in ('green', 'blue', 'gray')),
  logo text not null default '',
  highlights text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  visible boolean not null default true,
  sort_order int not null default 0,
  quote text not null check (btrim(quote) <> ''),
  name text not null check (btrim(name) <> ''),
  role text not null default '',
  avatar text not null default '',
  label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skill_groups (
  id uuid primary key default gen_random_uuid(),
  visible boolean not null default true,
  sort_order int not null default 0,
  title text not null check (btrim(title) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.skill_groups (id) on delete cascade,
  visible boolean not null default true,
  sort_order int not null default 0,
  name text not null check (btrim(name) <> ''),
  icon text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index skills_group_id_idx on public.skills (group_id);

-- ---------------------------------------------------------------- publishing
create table public.deploys (
  id bigint generated always as identity primary key,
  requested_by uuid default auth.uid(),
  requested_at timestamptz not null default now(),
  status text not null default 'requested'
    check (status in ('requested', 'building', 'live', 'failed')),
  request_id bigint,            -- pg_net request id of the GitHub call
  run_url text,
  finished_at timestamptz,
  note text
);

-- When content last changed, for "unpublished changes" (deletes included).
create table public.content_state (
  id int primary key default 1 check (id = 1),
  changed_at timestamptz not null default now()
);
insert into public.content_state (id) values (1);

create function public.touch_content_state() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.content_state set changed_at = now() where id = 1;
  return null;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['sections', 'stats', 'projects', 'experiences', 'testimonials',
                           'skill_groups', 'skills'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
    execute format('create trigger touch_content_state after insert or update or delete on public.%I
                    for each statement execute function public.touch_content_state()', t);
  end loop;
end
$$;
