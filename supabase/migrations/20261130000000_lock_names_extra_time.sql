-- Hosts can lock a game (nobody else can join) and give it random names; players can be given extra time.
-- Players may now also join a game that has already started (see join() in lib/game.ts).
--
-- Extra time: a player with `extra` gets 1.5x every question's time. The round still ends early once nobody who can
-- answer is left: players without extra time can't answer after the normal buzzer, so from then on only unanswered
-- extra-time players keep it open, up to 1.5x the time. Their points scale with their own, longer window.

alter table public.buzz_games
  add column locked boolean not null default false,
  add column random_names boolean not null default false;
alter table public.buzz_players add column extra boolean not null default false;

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
      select 1 from public.buzz_players where pin = p_pin and extra and (answer is null or (answer ->> 'q')::int <> g.q_index)) then
      perform public.buzz_end_question(p_pin, g.q_index);
    end if;
    return 'too_late';
  end if;
  if kind in ('type', 'order') then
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

  -- End the round once nobody who can still answer is left.
  if not exists (select 1 from public.buzz_players
                  where pin = p_pin and (answer is null or (answer ->> 'q')::int <> g.q_index)
                    and (extra or ms <= t_ms + 300)) then
    perform public.buzz_end_question(p_pin, g.q_index);
    return 'ended';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.buzz_answer(text, text, text, int, timestamptz, int, text) from public, anon, authenticated;
grant execute on function public.buzz_answer(text, text, text, int, timestamptz, int, text) to service_role;

-- Same as before, except each player's speed is measured against their own time (1.5x with extra time).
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

  with s0 as (
    select p.id, p.streak, p.answer, t_ms * case when p.extra then 1.5 else 1 end as p_ms
    from public.buzz_players p
    where p.pin = p_pin
  ), s as (
    select s0.id, s0.streak, s0.p_ms,
           (s0.answer is not null and (s0.answer ->> 'q')::int = p_q) as answered,
           (s0.answer ->> 'choice')::int as choice,
           least(greatest(coalesce((s0.answer ->> 'ms')::numeric, 0), 0), s0.p_ms) as ms
    from s0
  ), pts as (
    select s.id, s.answered, s.choice, s.ms,
           (not poll and s.answered and s.choice = correct) as ok,
           -- 1000 for an instant answer down to 500 at the player's buzzer, x2 on double rounds,
           -- plus +100 per previous answer in the streak (max +500).
           case when not poll and s.answered and s.choice = correct
                then (round(1000 * (1 - s.ms / s.p_ms / 2)) * mult)::int + least(s.streak, 5) * 100 else 0 end as gained,
           case when not poll and s.answered and s.choice = correct then least(s.streak, 5) * 100 else 0 end as bonus
    from s
  )
  update public.buzz_players p
     set score     = p.score + pts.gained,
         streak    = case when poll then p.streak when pts.ok then p.streak + 1 else 0 end,
         last      = jsonb_build_object('correct', pts.ok, 'points', pts.gained, 'bonus', pts.bonus, 'missed', not pts.answered, 'poll', poll),
         prev_rank = p.rank,
         history   = p.history || jsonb_build_array(jsonb_build_object(
                       'q', p_q,
                       'choice', case when pts.answered then pts.choice end,
                       'ms', case when pts.answered then round(pts.ms) end,
                       'correct', pts.ok,
                       'points', pts.gained))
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
