-- Projects can show a video or GIF as their media. The poster is a still image shown before a
-- video loads, and instead of motion for visitors who prefer reduced motion.
alter table public.projects add column if not exists poster text not null default '';
