create table if not exists public.scores (
  id bigint generated always as identity primary key,
  player_name text not null
    check (char_length(player_name) between 1 and 16),
  score integer not null
    check (score >= 0 and score <= 1000000),
  created_at timestamptz default now()
);

alter table public.scores enable row level security;

drop policy if exists "Anyone can view leaderboard" on public.scores;
create policy "Anyone can view leaderboard"
on public.scores for select to anon, authenticated
using (true);

drop policy if exists "Anyone can submit scores" on public.scores;
create policy "Anyone can submit scores"
on public.scores for insert to anon, authenticated
with check (
  score >= 0 and score <= 1000000
  and char_length(player_name) between 1 and 16
);

create index if not exists scores_rank_idx
on public.scores(score desc);
