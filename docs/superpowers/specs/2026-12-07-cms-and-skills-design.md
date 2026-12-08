# Portfolio CMS (Supabase) and Skills section — design

Date: 2026-12-07 · Branch: `feat/cms-and-skills`

## Goal

The owner edits every piece of site content from an admin panel and publishes it, with hosting
staying free (GitHub Pages + Supabase free tier). Add a Skills section with the Auravine Spline
robot whose head follows the pointer.

Decisions taken with the owner:

- **Publish on demand, ~2 minutes.** Content is baked into the static export at build time; the
  live site never reads Supabase at runtime.
- **A new Supabase project** dedicated to the portfolio.
- **Robot hero + one skill grid**, on the home page between About Me and Experience.
- **Publish trigger: a database function** (`request_publish`) that calls GitHub with a token kept
  in Supabase Vault; a daily scheduled rebuild is the safety net and keeps the free project awake.

## Architecture

```
/admin/ (static page, supabase-js) ──login──▶ Supabase Auth (sign-ups off)
     │ save                                   Postgres + RLS (anon reads visible rows; admin writes)
     │ upload                                 Storage bucket "media" (public read, admin write)
     │ Publish ──▶ request_publish() ──pg_net──▶ GitHub repository_dispatch "publish"
GitHub Actions: Python fetch.py ─▶ content/site.json + public/media/* ─▶ next build ─▶ Pages
                └─ mark_deploy.py marks the deploy row live / failed (service key in GH secrets)
```

- `content/site.json` is committed. It is the local-dev source and the build's fallback when
  Supabase is unreachable, paused or returns invalid data — a deploy never breaks.
- Components read typed content from `lib/content` (replaces `lib/data.ts`, `lib/projects.ts`).

## Data model

Single blocks — table `sections (key text pk, data jsonb, updated_at)`, keys:
`profile`, `hero`, `what_i_do`, `about_me`, `skills_intro`, `testimonials_intro`, `footer`.
Field shapes are defined once in Python (pydantic, `scripts/content/schema.py`) and mirrored in
TypeScript (`lib/content/types.ts`).

Lists — one table each, every row has `id uuid`, `visible bool`, `sort_order int`, timestamps:
`projects`, `experiences`, `testimonials`, `stats`, `skill_groups`, `skills (group_id → skill_groups)`.
Project numbers come from order. `deploys` logs each publish (requested / live / failed).

Access (RLS + grants): anon reads visible list rows and all sections; `is_admin()` (membership in
`admins`) gates every write and hidden-row read; `deploys` and `request_publish()` are admin-only;
bucket `media` is public-read, admin-write. Sign-ups disabled in the dashboard.

## Admin panel

Static route `/admin/`, views switched with `?view=…&id=…` (no dynamic segments in a static
export), `noindex`. Screens: Dashboard (live vs unpublished, Publish, deploy history), Sections
(forms per block), Projects / Experience / Testimonials / Stats / Skills (add, edit, delete,
reorder, visible toggle), Media (upload, preview, delete, copy path). Guards: required-field
validation mirrored by DB checks, unsaved-changes warning, delete confirmation.

## Publish flow and errors

`request_publish()`: admin check → refuse if a request exists in the last 2 minutes → insert
`deploys` row → `net.http_post` to GitHub with the Vault token. Workflow triggers: push,
`workflow_dispatch`, `repository_dispatch: publish`, daily cron. Fetch failure → committed
fallback + warning. A deploy row still `requested` after 10 minutes is shown as stalled with a
link to GitHub Actions; a failed build is marked `failed` and the old site stays up.

## Skills section (part 4)

- Full-viewport band: the Spline scene `https://prod.spline.design/qVnpleqGGhqRlQYK/scene.splinecode`
  as background, the title + subtitle over it, floating tech icons (editable list) that brighten
  as the pointer nears. Below it, skill groups in a grid (icon, name, short note).
- The scene loads only when the section approaches the viewport (`@splinetool/react-spline`,
  client-only dynamic import) and pauses off screen. Fixed section height, so loading never
  shifts the GSAP pins below (verified; no refresh needed).
- No pointer (touch) or `prefers-reduced-motion`: no WebGL; a still poster of the robot is shown.
  Scene fetch failure: the poster stays.
- Light theme: robot sits on `#f9fdff` with a bottom fade into the grid.

## Project media: images, GIFs and videos (added on request)

`projects.image` may be an image, GIF or MP4/WebM video (by extension); optional `poster`.
Every kind reveals with scroll as its card arrives (clip-path inset 12%/9% → 0, radius 28 → 18px,
scale 1.08 → 1, measured from a marker above the card so it completes exactly when the card
settles). Videos load within one screen of the viewport, play only while their card is the front
of the stack and pause when covered; a pause/play button (WCAG 2.2.2) and a playback bar.
Reduced motion: no reveal, no autoplay (Play button), GIF replaced by its poster when set.
Rejected: scrubbing video with scroll (uploaded videos aren't keyframe-dense, so seeking stutters,
and GIFs can't be scrubbed).

## Fixes for editable counts

ProjectsStack's trailing spacer is sized from the number of projects; What I Do stores sentences
and splits words in code.

## Testing

- Python (`uv run pytest` in `scripts/content/`): schema validation, fallback, media path rewrite,
  and DB tests on a throwaway local PostgreSQL cluster (migrations, RLS, storage, publish
  function, rate limit).
- Site: `npm run lint`, `tsc`, `npm run build`, Playwright on the built site (all sections render
  from JSON, Skills robot loads and follows the pointer, fallback on touch/reduced motion, pins
  unchanged).
- Admin: Playwright against a local stand-in for Supabase (real PostgREST over the local
  cluster if obtainable, else a fake), covering login, edit, reorder, visible toggle, upload,
  publish.

## Out of scope

Live preview of unpublished edits, multi-language, multiple admin users, blog.
