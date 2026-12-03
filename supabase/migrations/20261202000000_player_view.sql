-- Everything one phone's screen needs, in one call and a few hundred bytes, so a 500-player game doesn't make every
-- phone download the whole quiz and every other player on each refresh. Used by getView() in lib/game.ts.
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
      'total', jsonb_array_length(qs),
      'question', case when g.q_index >= 0 then qs -> g.q_index end,
      'next_image', case when nxt >= 0 then qs -> nxt ->> 'image' end),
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
                where pin = p_pin and extra and (answer is null or (answer ->> 'q')::int <> g.q_index)));
end;
$$;

revoke all on function public.buzz_player_view(text, text, text) from public, anon, authenticated;
grant execute on function public.buzz_player_view(text, text, text) to service_role;
