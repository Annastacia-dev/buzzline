-- Feedback, feature requests and bug reports sent from /feedback, read in the admin dashboard (/admin).
--
-- `email` is optional and only there so the admin can reply. `page` is the Buzzline page the person came from, and
-- `device` a short browser/OS description, kept for bug reports only.
-- Server-only: RLS is on with no policies, and only the secret key (used by the API routes) can read or write.

create table public.buzz_feedback (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('feedback', 'idea', 'bug')),
  message text not null check (char_length(message) between 1 and 4000),
  email text check (email is null or char_length(email) <= 200),
  page text check (page is null or char_length(page) <= 200),
  device text check (device is null or char_length(device) <= 200),
  status text not null default 'new' check (status in ('new', 'done'))
);
create index buzz_feedback_at on public.buzz_feedback (at desc);
alter table public.buzz_feedback enable row level security;
