# Content admin (Supabase) — setup and use

The site stays a static export on GitHub Pages. Content lives in a free Supabase project and is
edited at **`/admin/`**. Pressing **Publish** rebuilds the site (about 2 minutes). Nothing reads
Supabase at runtime, so the live site keeps working even if the project is paused or down.

**Saved is not private.** Any build publishes everything saved and visible: the Publish button,
a push to `main`, or the daily 03:00 UTC build. To keep something back, switch it to hidden.

If a build can't read Supabase (outage, paused project, invalid content), it **fails on purpose**:
GitHub Pages keeps serving the current site and the dashboard shows the publish as failed, rather
than deploying an older copy.

```
/admin/ ──save──▶ Supabase (Postgres + Storage, row-level security)
        ──Publish──▶ request_publish() ──▶ GitHub "publish" event ──▶ Actions:
            fetch.py (published content + media) ▶ next build ▶ GitHub Pages ▶ status back
```

## One-time setup (about 15 minutes)

### 1. Create the Supabase project
1. <https://supabase.com/dashboard> → **New project** (free plan). Note the **Project URL**, the
   **anon** key and the **service_role** key (Project Settings → API).
2. **Authentication → Sign In / Providers → Email**: turn **off** "Allow new users to sign up".
3. **Authentication → Users → Add user**: create your admin login (email + password, auto-confirm).

### 2. Create the tables, rules and bucket
Run the files in `supabase/migrations/` **in name order** in the SQL editor (or
`supabase db push` with the Supabase CLI). They create the content tables, the access rules, the
public `media` bucket and the publish function.

### 3. Load today's content and make yourself admin
```bash
cp .env.example .env          # fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
npm run content:seed -- --admin-email you@example.com
```
This copies `content/site.json` into the database and lists your user in `public.admins`.
(`--replace` reloads it later, deleting what is there; `--admin-only` only grants admin.)

### 4. Let Publish start a GitHub build
1. GitHub → Settings → Developer settings → **Fine-grained tokens** → new token, repository access
   **only `ImtiazAhammad.github.io`**, permission **Contents: Read and write**. Set an expiry you
   will remember (the dashboard explains a 401 when it lapses).
2. In the Supabase SQL editor:
   ```sql
   select vault.create_secret('github_pat_…', 'github_token');
   select vault.create_secret('ImtiazAhammad/ImtiazAhammad.github.io', 'github_repo');
   ```
   To rotate later: `select vault.update_secret((select id from vault.secrets where name = 'github_token'), 'new token');`

### 5. Tell the GitHub build about Supabase
Repository → Settings → Secrets and variables → **Actions**:

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| Variable | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key (public by design) |
| **Secret** | `SUPABASE_SERVICE_ROLE_KEY` | service_role key (only used to record publish status) |

Push (or run the workflow once by hand). From then on `/admin/` works on the live site.

## Using it
- **Sections**: text and images that appear once (profile, hero, What I Do, About Me, headings,
  footer, the robot's floating icons).
- **Projects / Experience / Testimonials / Stats / Skills**: add, edit, delete, reorder (↑ ↓),
  and hide with the switch. Hidden rows never reach the site.
- **Project media** can be an image, a **GIF** or an **MP4/WebM video**. Videos play while their
  card is at the front of the stack and pause when the next card covers them; set a **poster**
  for a nicer first frame and for visitors who prefer reduced motion. Keep videos short and
  small (H.264 MP4, ~720p, a few MB): they are served from GitHub Pages.
- **Media**: upload images, PDFs and videos (50 MB max each). Files still used by the content
  can't be deleted.
- **Dashboard → Publish** after editing. Status: *Publishing…* → *Live*. If a publish is stuck,
  the dashboard shows GitHub's answer (for example an expired token).

Icons for skills: a [Devicon](https://devicon.dev) name (`pytorch`), a
[Simple Icons](https://simpleicons.org) name with `si:` (`si:langchain`), an uploaded image, or
empty for initials.

## Local development
- `npm run dev` uses the committed `content/site.json`; no Supabase needed.
- `npm run content:pull` fetches the latest published content (and media into `public/media/`).
  Commit both now and then so local development and the pre-Supabase fallback stay current.
- With `NEXT_PUBLIC_SUPABASE_*` in `.env.local`, `/admin/` in `npm run dev` edits the real project.

## Tests
- `npm run content:test` — 98 Python tests: schema, fetch fallbacks, seed→fetch round trip,
  migrations and access rules on a throwaway PostgreSQL (needs `initdb`/`pg_ctl` installed), and
  HTTP end-to-end tests against a local Supabase stand-in.
- `npm run admin:local` — after building with
  `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3200` and the stand-in's anon key, serves the site
  and a seeded local "Supabase" on port 3200 (`admin@example.test` / `admin-pass`) for clicking
  through the admin without touching real data.

## Free-tier notes
- Supabase pauses free projects after a period of inactivity; the daily scheduled build reads
  from it, which counts as activity. GitHub turns off scheduled workflows in public repositories
  after 60 days with no repository activity: if that happens, re-enable it under Actions (or
  publish/push now and then). A paused project never takes the live site down; it only makes
  builds fail until you restore it in the Supabase dashboard.
- GitHub Pages and Actions are free for this public repository.
