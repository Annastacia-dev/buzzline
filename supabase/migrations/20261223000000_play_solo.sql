-- Play solo (/solo): five questions alone on a phone, against a recording of someone who answered the same five, or
-- against the computer. One row per game. A finished game is the recording the next person can play against, so the row
-- keeps its own copy of the questions. Only the server touches it (lib/solo.ts).

create table public.buzz_solo_runs (
  id           text primary key check (id ~ '^[A-Za-z0-9]{12}$'),
  token        text not null,
  topic        text not null check (char_length(topic) between 1 and 220),  -- a ready-made quiz's slug, or "ai:<topic>"
  set_key      text not null,                                               -- a hash of the five questions
  quiz         jsonb not null,
  name         text not null check (char_length(name) between 1 and 24),    -- made up by the server, never typed
  avatar       int not null default 0,
  score        int not null default 0,
  streak       int not null default 0,
  q_index      int not null default -1,       -- -1: looking at who they're up against, no clock running
  q_start      timestamptz not null default now(),
  answered_q   int not null default -1,
  last         jsonb,
  history      jsonb not null default '[]'::jsonb,   -- [{ q, correct, points, ms }]
  rival        jsonb not null,                       -- { kind, level?, name, avatar, history }
  again        boolean not null default false,       -- this browser has seen these five before
  recording    boolean not null default false,       -- finished, and fair to play against
  finished_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index buzz_solo_runs_topic_idx on public.buzz_solo_runs (topic, created_at desc) where recording;
create index buzz_solo_runs_created_idx on public.buzz_solo_runs (created_at);

-- RLS on with no policies, and no table rights: browsers can't read or write it.
alter table public.buzz_solo_runs enable row level security;
revoke all on public.buzz_solo_runs from anon, authenticated;
