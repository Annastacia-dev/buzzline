-- Two games, with no new tables or columns: their rounds are questions in buzz_games.quiz like every other game's.
--
-- * Act It Out (kind 'act'): the actor (buzz_games.drawer) acts out words one after another and taps "got it" or "skip"
--   on their phone (buzz_act, new). The round keeps its words in `answers` and how each went in `tally`.
-- * Most Likely To (kind 'most'): everyone votes for a player (`answers` are names, `ids` the players).
-- * buzz_end_question scores both; every other kind is scored exactly as before.
-- * buzz_player_view also returns the actor's team; buzz_admin_stats counts both games (visits: /act and /most).

-- The actor's phone: a word was guessed (p_ok, with who guessed it when there are no teams) or skipped. p_n is how many
-- words were done before this one, so a double tap counts once. The round ends early if the words run out.
create or replace function public.buzz_act(
  p_pin text, p_id text, p_token text, p_n int, p_ok boolean, p_by text, p_arrived timestamptz)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  g     public.buzz_games;
  q     jsonb;
  tally jsonb;
  slow  boolean;
  ms    numeric;
begin
  select * into g from public.buzz_games where pin = p_pin for update;
  if not found then return 'no_game'; end if;
  select p.extra into slow from public.buzz_players p where p.id::text = p_id and p.token = p_token and p.pin = p_pin;
  if not found then return 'not_in_game'; end if;
  q := g.quiz -> 'questions' -> g.q_index;
  if g.state <> 'question' or q ->> 'kind' is distinct from 'act' then return 'too_late'; end if;
  if g.drawer::text is distinct from p_id then return 'not_actor'; end if;
  ms := extract(epoch from (p_arrived - g.q_start)) * 1000;
  if ms < 0 then return 'not_open'; end if;
  if ms > (q ->> 'time')::numeric * 1000 * (case when slow then 1.5 else 1 end) + 300 then
    perform public.buzz_end_question(p_pin, g.q_index);
    return 'too_late';
  end if;
  tally := coalesce(q -> 'tally', '[]'::jsonb);
  if p_n is distinct from jsonb_array_length(tally) then return 'already'; end if;
  if p_ok and g.teams = 0 and not exists (
    select 1 from public.buzz_players where pin = p_pin and id::text = p_by and id <> g.drawer) then return 'bad_choice'; end if;

  tally := tally || jsonb_build_array(jsonb_build_object('ok', p_ok, 'by', case when p_ok and g.teams = 0 then p_by end));
  update public.buzz_games set quiz = jsonb_set(quiz, array['questions', g.q_index::text, 'tally'], tally) where pin = p_pin;
  if jsonb_array_length(tally) >= jsonb_array_length(q -> 'answers') then
    perform public.buzz_end_question(p_pin, g.q_index);
    return 'ended';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.buzz_act(text, text, text, int, boolean, text, timestamptz) from public, anon, authenticated;
grant execute on function public.buzz_act(text, text, text, int, boolean, text, timestamptz) to service_role;

create or replace function public.buzz_answer(
  p_pin text, p_id text, p_token text, p_choice int, p_arrived timestamptz,
  p_q int default null, p_kind text default 'choice')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  g       public.buzz_games;
  q       jsonb;
  kind    text;
  t_ms    numeric;  -- the question's time
  p_ms    numeric;  -- this player's time (1.5x with extra time)
  ms      numeric;
  n       int;
  has_extra boolean;
begin
  select * into g from public.buzz_games where pin = p_pin for update;
  if not found then return 'no_game'; end if;
  if g.state <> 'question' then return 'too_late'; end if;
  if p_q is not null and p_q <> g.q_index then return 'too_late'; end if;

  select p.extra into has_extra from public.buzz_players p where p.id::text = p_id and p.token = p_token and p.pin = p_pin;
  if not found then return 'not_in_game'; end if;

  q    := g.quiz -> 'questions' -> g.q_index;
  kind := coalesce(q ->> 'kind', 'choice');
  t_ms := (q ->> 'time')::numeric * 1000;
  p_ms := t_ms * case when has_extra then 1.5 else 1 end;
  ms   := extract(epoch from (p_arrived - g.q_start)) * 1000;
  if ms < 0 then return 'not_open'; end if;
  if ms > p_ms + 300 then
    -- This player's buzzer has gone. Close the round too, unless someone with extra time is still answering.
    if ms > t_ms * 1.5 + 300 or not exists (
      select 1 from public.buzz_players where pin = p_pin and extra and id is distinct from g.drawer
         and (answer is null or (answer ->> 'q')::int <> g.q_index)) then
      perform public.buzz_end_question(p_pin, g.q_index);
    end if;
    return 'too_late';
  end if;
  if kind = 'draw' then
    if p_kind is distinct from 'draw' or p_choice is distinct from 0 then return 'bad_choice'; end if;
    if g.drawer::text = p_id then return 'drawer'; end if;
  elsif kind = 'act' then
    return 'bad_choice';  -- nobody answers in Act It Out: the actor's phone keeps score (buzz_act)
  elsif kind = 'who' then
    if p_kind is distinct from 'choice' or p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q -> 'answers') then return 'bad_choice'; end if;
    if g.drawer::text = p_id then return 'drawer'; end if;
  elsif kind in ('type', 'order') then
    if p_kind is distinct from kind or p_choice is null or p_choice not in (0, 1) then return 'bad_choice'; end if;
  else
    if p_kind <> 'choice' or p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q -> 'answers') then return 'bad_choice'; end if;
  end if;

  update public.buzz_players
     set answer = jsonb_build_object('q', g.q_index, 'choice', p_choice, 'ms', round(least(ms, p_ms)))
   where id::text = p_id and token = p_token and pin = p_pin
     and (answer is null or (answer ->> 'q')::int <> g.q_index);
  get diagnostics n = row_count;
  if n = 0 then return 'already'; end if;

  -- End the round once nobody who can still answer is left (the drawer never answers).
  if not exists (select 1 from public.buzz_players
                  where pin = p_pin and id is distinct from g.drawer
                    and (answer is null or (answer ->> 'q')::int <> g.q_index)
                    and (extra or ms <= t_ms + 300)) then
    perform public.buzz_end_question(p_pin, g.q_index);
    return 'ended';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.buzz_answer(text, text, text, int, timestamptz, int, text) from public, anon, authenticated;
grant execute on function public.buzz_answer(text, text, text, int, timestamptz, int, text) to service_role;

create or replace function public.buzz_end_question(p_pin text, p_q int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  g        public.buzz_games;
  q        jsonb;
  t_ms     numeric;
  correct  int;
  mult     int;
  poll     boolean;
  draw     boolean;
  who      boolean;
  guessers int;
  got      int;
  fooled   int := 0;
  d_pts    int := 0;
  kind     text;
  tally    jsonb;    -- act: the words so far, [{ok, by}]
  a_team   int;      -- act: the actor's team
  crown    jsonb;    -- most: the places (in answers) of whoever got the most votes
begin
  select * into g from public.buzz_games where pin = p_pin for update;
  if not found or g.state <> 'question' or g.q_index <> p_q then
    return false;
  end if;

  q       := g.quiz -> 'questions' -> p_q;
  t_ms    := (q ->> 'time')::numeric * 1000;
  correct := (q ->> 'correct')::int;
  mult    := case when coalesce((q ->> 'double')::boolean, false) then 2 else 1 end;
  poll    := coalesce(q ->> 'kind', 'choice') = 'poll';
  who     := coalesce(q ->> 'kind', 'choice') = 'who';
  -- A Who Said It writer sits their round out like a drawer, so both are "the drawer" below.
  draw    := coalesce(q ->> 'kind', 'choice') in ('draw', 'who') and g.drawer is not null;

  kind    := coalesce(q ->> 'kind', 'choice');

  if draw then
    select count(*),
           count(*) filter (where answer is not null and (answer ->> 'q')::int = p_q and (answer ->> 'choice')::int = correct),
           count(*) filter (where answer is not null and (answer ->> 'q')::int = p_q and (answer ->> 'choice')::int <> correct)
      into guessers, got, fooled
      from public.buzz_players where pin = p_pin and id <> g.drawer;
    -- A drawing scores for every player who got it; a Who Said It answer for every player it fooled.
    d_pts := case when guessers = 0 then 0
                  when who then round(1000.0 * fooled / guessers)::int
                  else round(1000.0 * got / guessers)::int end;
  end if;

  if kind = 'act' then
    -- 100 a word. In teams everyone on the actor's team gets it (a team's score is its players' average); without
    -- teams the actor gets it, and so does whoever guessed.
    tally := coalesce(q -> 'tally', '[]'::jsonb);
    select count(*) into got from jsonb_array_elements(tally) t where (t ->> 'ok')::boolean;
    select p.team into a_team from public.buzz_players p where p.id = g.drawer;
    with n as (
      select p.id, p.team,
             case when g.teams > 0 then case when p.team = a_team then got else 0 end
                  when p.id = g.drawer then got
                  else (select count(*) from jsonb_array_elements(tally) t where (t ->> 'ok')::boolean and t ->> 'by' = p.id::text) end::int as words
      from public.buzz_players p where p.pin = p_pin
    )
    update public.buzz_players p
       set score     = p.score + n.words * 100,
           last      = jsonb_build_object('correct', n.words > 0, 'points', n.words * 100, 'bonus', 0, 'missed', false,
                                          'act', true, 'words', n.words, 'actor', p.id is not distinct from g.drawer,
                                          'side', coalesce(g.teams > 0 and n.team = a_team, false)),
           prev_rank = p.rank,
           history   = p.history || jsonb_build_array(jsonb_build_object(
                         'q', p_q, 'choice', null, 'ms', null, 'correct', n.words > 0, 'points', n.words * 100, 'drawer', false))
      from n where p.id = n.id;

  elsif kind = 'most' then
    -- Whoever gets the most votes (at least two) is crowned: 500 for voting for them, 250 for being them.
    with v as (
      select (p.answer ->> 'choice')::int as c, count(*) as n from public.buzz_players p
       where p.pin = p_pin and p.answer is not null and (p.answer ->> 'q')::int = p_q group by 1
    )
    select coalesce(jsonb_agg(v.c order by v.c), '[]'::jsonb) into crown
      from v where v.n >= 2 and v.n = (select max(x.n) from v x);
    with s as (
      select p.id,
             (p.answer is not null and (p.answer ->> 'q')::int = p_q) as answered,
             (p.answer ->> 'choice')::int as choice, (p.answer ->> 'ms')::numeric as ms,
             (select (i.n - 1)::int from jsonb_array_elements_text(q -> 'ids') with ordinality i(v, n) where i.v = p.id::text) as place
      from public.buzz_players p where p.pin = p_pin
    ), m as (
      select s.*,
             (s.answered and crown @> to_jsonb(s.choice)) as agreed,
             coalesce(crown @> to_jsonb(s.place), false) as crowned,
             (select count(*) from s o where o.answered and o.choice = s.place)::int as votes
      from s
    ), pts as (
      select m.*, case when m.agreed then 500 else 0 end + case when m.crowned then 250 else 0 end as gained from m
    )
    update public.buzz_players p
       set score     = p.score + pts.gained,
           last      = jsonb_build_object('correct', pts.agreed or pts.crowned, 'points', pts.gained, 'bonus', 0, 'missed', not pts.answered,
                                          'most', true, 'agreed', pts.agreed, 'crowned', pts.crowned, 'votes', pts.votes, 'crown', crown),
           prev_rank = p.rank,
           history   = p.history || jsonb_build_array(jsonb_build_object(
                         'q', p_q, 'choice', case when pts.answered then pts.choice end, 'ms', case when pts.answered then round(pts.ms) end,
                         'correct', pts.agreed, 'points', pts.gained, 'drawer', false))
      from pts where p.id = pts.id;

  else
  with s0 as (
    select p.id, p.streak, p.answer, t_ms * case when p.extra then 1.5 else 1 end as p_ms,
           (draw and p.id = g.drawer) as is_drawer
    from public.buzz_players p
    where p.pin = p_pin
  ), s as (
    select s0.id, s0.streak, s0.p_ms, s0.is_drawer,
           (s0.answer is not null and (s0.answer ->> 'q')::int = p_q) as answered,
           (s0.answer ->> 'choice')::int as choice,
           least(greatest(coalesce((s0.answer ->> 'ms')::numeric, 0), 0), s0.p_ms) as ms
    from s0
  ), pts as (
    select s.id, s.answered, s.choice, s.ms, s.is_drawer,
           (not poll and not s.is_drawer and s.answered and s.choice = correct) as ok,
           -- 1000 for an instant answer down to 500 at the player's buzzer, x2 on double rounds,
           -- plus +100 per previous answer in the streak (max +500). The drawer: their share, worked out above.
           case when s.is_drawer then d_pts
                when not poll and s.answered and s.choice = correct
                then (round(1000 * (1 - s.ms / s.p_ms / 2)) * mult)::int + least(s.streak, 5) * 100 else 0 end as gained,
           case when not s.is_drawer and not poll and s.answered and s.choice = correct then least(s.streak, 5) * 100 else 0 end as bonus
    from s
  )
  update public.buzz_players p
     set score     = p.score + pts.gained,
         streak    = case when poll or pts.is_drawer then p.streak when pts.ok then p.streak + 1 else 0 end,
         last      = case when pts.is_drawer
                       then jsonb_build_object('correct', case when who then fooled > 0 else got > 0 end, 'points', pts.gained, 'bonus', 0, 'missed', false,
                                               'drawer', true, 'guessed', got, 'of', guessers, 'who', who, 'fooled', fooled)
                       else jsonb_build_object('correct', pts.ok, 'points', pts.gained, 'bonus', pts.bonus, 'missed', not pts.answered, 'poll', poll) end,
         prev_rank = p.rank,
         history   = p.history || jsonb_build_array(jsonb_build_object(
                       'q', p_q,
                       'choice', case when pts.answered then pts.choice end,
                       'ms', case when pts.answered then round(pts.ms) end,
                       'correct', pts.ok,
                       'points', pts.gained,
                       'drawer', pts.is_drawer))
    from pts
   where p.id = pts.id;
  end if;

  with r as (
    select id, row_number() over (order by score desc, joined_at asc) as rn
    from public.buzz_players where pin = p_pin
  )
  update public.buzz_players p set rank = r.rn from r where p.id = r.id;

  update public.buzz_games set state = 'reveal', updated_at = now() where pin = p_pin;
  return true;
end;
$$;

revoke all on function public.buzz_end_question(text, int) from public, anon, authenticated;
grant execute on function public.buzz_end_question(text, int) to service_role;

create or replace function public.buzz_player_view(p_pin text, p_id text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g    public.buzz_games;
  me   public.buzz_players;
  qs   jsonb;
  nxt  int;
begin
  select * into g from public.buzz_games where pin = p_pin;
  if not found then return jsonb_build_object('closed', true); end if;
  select * into me from public.buzz_players where pin = p_pin and id::text = p_id and token = p_token;
  if not found then return jsonb_build_object('kicked', true); end if;

  qs  := g.quiz -> 'questions';
  nxt := case when g.state = 'lobby' then 0 when g.state = 'end' then -1 else g.q_index + 1 end;

  return jsonb_build_object(
    'game', jsonb_build_object(
      'pin', g.pin, 'state', g.state, 'q_index', g.q_index, 'q_start', g.q_start, 'teams', g.teams,
      'title', g.quiz ->> 'title', 'theme', g.quiz ->> 'theme', 'effect', g.quiz ->> 'effect', 'fall', g.quiz ->> 'fall',
      'mode', g.quiz ->> 'mode',
      'prompts', g.quiz -> 'who' -> 'prompts',
      'total', jsonb_array_length(qs),
      'question', case when g.q_index >= 0 then qs -> g.q_index end,
      'next_image', case when nxt >= 0 then qs -> nxt ->> 'image' end,
      'drawer', g.drawer,
      'drawer_name', (select d.name from public.buzz_players d where d.id = g.drawer),
      'drawer_team', (select d.team from public.buzz_players d where d.id = g.drawer),
      'drawer_avatar', (select d.avatar from public.buzz_players d where d.id = g.drawer)),
    'me', jsonb_build_object(
      'id', me.id, 'name', me.name, 'avatar', me.avatar, 'score', me.score, 'streak', me.streak, 'rank', me.rank,
      'answer', me.answer, 'last', me.last, 'joined_at', me.joined_at, 'team', me.team, 'extra', me.extra),
    'count', (select count(*) from public.buzz_players where pin = p_pin),
    -- the player just ahead in the standings (score, then who joined first)
    'behind', (select jsonb_build_object('name', o.name, 'score', o.score) from public.buzz_players o
                where o.pin = p_pin and (o.score > me.score or (o.score = me.score and o.joined_at < me.joined_at))
                order by o.score asc, o.joined_at desc limit 1),
    'teams', case when g.teams > 0 then (select coalesce(jsonb_agg(jsonb_build_object('team', t.team, 'total', t.total, 'n', t.n)), '[]')
                from (select team, sum(score) as total, count(*) as n from public.buzz_players where pin = p_pin and team is not null group by team) t) end,
    -- someone with extra time still to answer keeps the round open past the normal buzzer (in Act It Out, only the actor)
    'extra_waiting', g.state = 'question' and exists (select 1 from public.buzz_players
                where pin = p_pin and extra and case when qs -> g.q_index ->> 'kind' = 'act' then id = g.drawer
                  else id is distinct from g.drawer and (answer is null or (answer ->> 'q')::int <> g.q_index) end));
end;
$$;

revoke all on function public.buzz_player_view(text, text, text) from public, anon, authenticated;
grant execute on function public.buzz_player_view(text, text, text) to service_role;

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
             when 'who' then path = '/who'
             when 'act' then path = '/act'
             when 'most' then path = '/most'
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
              union all select 'quiz', null union all select 'draw', null union all select 'who', null
              union all select 'act', null union all select 'most', null) x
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
