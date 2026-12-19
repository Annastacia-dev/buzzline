-- A record of each game played, for the admin dashboard: the title, the questions as hosted, and the results report
-- (players' nicknames and scores, and how each question went). Live games are deleted when they end; this stays.
-- Rows older than 90 days are deleted by the app whenever a game starts (lib/game.ts, LOG_DAYS).
-- Only the server (service role) reads or writes it: row level security is on, with no policies.
create table public.buzz_game_log (
  id bigserial primary key,
  pin text not null,
  game text not null default 'quiz',          -- 'quiz', 'draw' or 'who'
  title text not null default '',
  teams int not null default 0,
  players int not null default 0,             -- players when the game started
  questions jsonb not null default '[]'::jsonb, -- the quiz's questions as they were hosted
  report jsonb,                               -- the host's results report (GameAnalytics), updated after each question
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  finished boolean not null default false     -- played to the last question
);
create index buzz_game_log_started on public.buzz_game_log (started_at);
create index buzz_game_log_pin on public.buzz_game_log (pin, started_at);
alter table public.buzz_game_log enable row level security;
