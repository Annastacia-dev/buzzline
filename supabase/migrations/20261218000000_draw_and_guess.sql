-- Draw & Guess: a game whose rounds are questions of kind 'draw'. Each round one player (buzz_games.drawer) draws a
-- secret word on their phone, the big screen shows the drawing live, and everyone else types guesses.
--
-- * A guess is checked by the server (lib/draw.ts); a right one is saved like a typed answer (choice 0).
-- * The drawer can't answer, and isn't waited for: the round ends early once every other player has guessed it.
-- * Scoring: guessers score like any question (faster = more, plus the streak bonus). The drawer scores
--   1000 x (share of guessers who got it), so a drawing everyone gets is worth a perfect answer. Their streak is kept.

alter table public.buzz_games add column drawer uuid;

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
  guessers int;
  got      int;
  d_pts    int := 0;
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
  draw    := coalesce(q ->> 'kind', 'choice') = 'draw' and g.drawer is not null;

  if draw then
    select count(*), count(*) filter (where answer is not null and (answer ->> 'q')::int = p_q and (answer ->> 'choice')::int = 0)
      into guessers, got
      from public.buzz_players where pin = p_pin and id <> g.drawer;
    d_pts := case when guessers > 0 then round(1000.0 * got / guessers)::int else 0 end;
  end if;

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
                       then jsonb_build_object('correct', got > 0, 'points', pts.gained, 'bonus', 0, 'missed', false, 'drawer', true, 'guessed', got, 'of', guessers)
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

-- As before, plus who is drawing this round (their id and name), for Draw & Guess.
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
      'total', jsonb_array_length(qs),
      'question', case when g.q_index >= 0 then qs -> g.q_index end,
      'next_image', case when nxt >= 0 then qs -> nxt ->> 'image' end,
      'drawer', g.drawer,
      'drawer_name', (select d.name from public.buzz_players d where d.id = g.drawer),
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
    -- someone with extra time still to answer keeps the round open past the normal buzzer
    'extra_waiting', g.state = 'question' and exists (select 1 from public.buzz_players
                where pin = p_pin and extra and id is distinct from g.drawer and (answer is null or (answer ->> 'q')::int <> g.q_index)));
end;
$$;

revoke all on function public.buzz_player_view(text, text, text) from public, anon, authenticated;
grant execute on function public.buzz_player_view(text, text, text) to service_role;
