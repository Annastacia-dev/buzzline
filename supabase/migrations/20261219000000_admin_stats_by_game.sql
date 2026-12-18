-- Admin stats per game. buzz_admin_stats gets p_game: 'all' (as before), 'quiz' or 'draw'.
--
-- Game events (game_hosted, game_started, game_finished, player_joined, ai_quiz) carry meta.game since this change.
-- Older ones have none and count as quiz, except AI word lists, which were already marked meta.draw.
-- For one game, quiz-only events (quizzes created, challenge links) count only for 'quiz', and visits are visits to
-- that game's own pages: /draw for Draw & Guess; the studio, ready-made quizzes and challenge links for quiz.
-- Also new: 'byGame' (each game's totals, for the overview) and 'words' (where Draw & Guess words came from).
--
-- The old three-argument version is replaced (the new one's p_game defaults to 'all', so old callers still work).

drop function if exists public.buzz_admin_stats(timestamptz, timestamptz, text);

create or replace function public.buzz_admin_stats(p_from timestamptz, p_to timestamptz, p_tz text default 'UTC', p_game text default 'all')
returns jsonb
language sql
stable
set search_path = public
as $$
  with raw as (
    select *, coalesce(meta->>'game', case when meta->>'draw' = 'true' then 'draw' else 'quiz' end) as game
    from buzz_events where at >= p_from and at < p_to
  ),
  e as (
    select * from raw
    where p_game = 'all'
       or (kind in ('game_hosted', 'game_started', 'game_finished', 'player_joined', 'ai_quiz') and game = p_game)
       or (kind in ('quiz_created', 'challenge_created', 'challenge_run', 'challenge_finished') and p_game = 'quiz')
       or (kind = 'visit' and case p_game
             when 'draw' then path = '/draw'
             when 'quiz' then path = '/host' or path like '/quiz%' or path like '/c/%'
             else false end)
  ),
  days as (
    select d::date as day
    from generate_series((p_from at time zone p_tz)::date, ((p_to - interval '1 second') at time zone p_tz)::date, interval '1 day') d
  ),
  daily as (
    select (at at time zone p_tz)::date as day,
      count(*) filter (where kind = 'visit') as visits,
      count(distinct visitor) filter (where kind = 'visit') as visitors,
      count(*) filter (where kind = 'quiz_created') as quizzes,
      count(distinct visitor) filter (where kind = 'quiz_created') as creators,
      count(*) filter (where kind = 'game_started') as games,
      count(*) filter (where kind = 'player_joined') as players,
      count(*) filter (where kind = 'challenge_run') as runs
    from e group by 1
  ),
  -- Unique people are counted per day (the hash changes daily), then summed over the period.
  uniq as (
    select kind, count(*) as n from (select distinct kind, (at at time zone p_tz)::date, visitor from e where visitor is not null) x group by kind
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'visits', (select count(*) from e where kind = 'visit'),
      'visitors', coalesce((select n from uniq where kind = 'visit'), 0),
      'quizzes', (select count(*) from e where kind = 'quiz_created'),
      'creators', coalesce((select n from uniq where kind = 'quiz_created'), 0),
      'hosted', (select count(*) from e where kind = 'game_hosted'),
      'hosts', coalesce((select n from uniq where kind = 'game_hosted'), 0),
      'games', (select count(*) from e where kind = 'game_started'),
      'finished', (select count(*) from e where kind = 'game_finished'),
      'players', (select count(*) from e where kind = 'player_joined'),
      'playersInGames', coalesce((select sum((meta->>'players')::int) from e where kind = 'game_started'), 0),
      'challenges', (select count(*) from e where kind = 'challenge_created'),
      'runs', (select count(*) from e where kind = 'challenge_run'),
      'runsFinished', (select count(*) from e where kind = 'challenge_finished'),
      'ai', (select count(*) from e where kind = 'ai_quiz')
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', days.day, 'visits', coalesce(visits, 0), 'visitors', coalesce(visitors, 0), 'quizzes', coalesce(quizzes, 0),
        'creators', coalesce(creators, 0), 'games', coalesce(games, 0), 'players', coalesce(players, 0), 'runs', coalesce(runs, 0)
      ) order by days.day), '[]'::jsonb)
      from days left join daily using (day)
    ),
    'sources', (
      select coalesce(jsonb_object_agg(s, n), '{}'::jsonb)
      from (select coalesce(meta->>'source', 'other') s, count(*) n from e where kind = 'quiz_created' group by 1) x
    ),
    'words', (
      select coalesce(jsonb_object_agg(w, n), '{}'::jsonb)
      from (select meta->>'words' w, count(*) n from e where kind = 'game_hosted' and meta ? 'words' group by 1) x
    ),
    'byGame', (
      select coalesce(jsonb_agg(jsonb_build_object('game', g, 'hosted', hosted, 'games', games, 'finished', finished, 'players', players) order by g), '[]'::jsonb)
      from (
        select g,
          count(*) filter (where kind = 'game_hosted') as hosted,
          count(*) filter (where kind = 'game_started') as games,
          count(*) filter (where kind = 'game_finished') as finished,
          count(*) filter (where kind = 'player_joined') as players
        from (select game as g, kind from raw where kind in ('game_hosted', 'game_started', 'game_finished', 'player_joined')
              union all select 'quiz', null union all select 'draw', null) x
        group by g
      ) y
    ),
    'pages', (
      select coalesce(jsonb_agg(jsonb_build_object('path', path, 'visits', n, 'visitors', u) order by n desc), '[]'::jsonb)
      from (select path, count(*) n, count(distinct visitor) u from e where kind = 'visit' group by path order by n desc limit 12) x
    ),
    'referrers', (
      select coalesce(jsonb_agg(jsonb_build_object('ref', ref, 'visits', n) order by n desc), '[]'::jsonb)
      from (select ref, count(*) n from e where kind = 'visit' and ref is not null group by ref order by n desc limit 10) x
    )
  );
$$;

revoke all on function public.buzz_admin_stats(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.buzz_admin_stats(timestamptz, timestamptz, text, text) to service_role;
