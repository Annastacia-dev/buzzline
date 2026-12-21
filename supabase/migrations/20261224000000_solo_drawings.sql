-- Solo Draw & Guess (/solo): drawings people make after a solo game, for the next players to guess. Only drawings made
-- there are kept: live Draw & Guess games still send theirs straight to the big screen and save nothing.
-- Every drawing is checked by AI before it is saved. A report takes it out of play until an admin has looked.
-- Only the server touches this table (lib/solo-draw.ts).

create table public.buzz_drawings (
  id           text primary key check (id ~ '^[A-Za-z0-9]{12}$'),
  word         text not null check (char_length(word) between 1 and 40),    -- always one of the ready-made words
  strokes      jsonb not null,                                              -- [{ id, c, w, p }], see lib/sketch.tsx
  name         text not null check (char_length(name) between 1 and 24),    -- the made-up name of the solo game it came from
  avatar       int not null default 0,
  run_id       text not null,                                               -- that game, to limit drawings per game
  status       text not null default 'live' check (status in ('live', 'reported', 'kept')),  -- kept: an admin said it's fine
  reports      int not null default 0,
  reported_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index buzz_drawings_status_idx on public.buzz_drawings (status, created_at desc);
create index buzz_drawings_run_idx on public.buzz_drawings (run_id);

-- RLS on with no policies, and no table rights: browsers can't read or write it.
alter table public.buzz_drawings enable row level security;
revoke all on public.buzz_drawings from anon, authenticated;
