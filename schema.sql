-- ProfitTrack-50: базовая защищённая схема.
-- Выполните этот файл в Supabase → SQL Editor → New query.
create extension if not exists pgcrypto;

create table if not exists public.challenge_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  initial_balance numeric(14,2) not null check (initial_balance > 0),
  current_balance numeric(14,2) not null check (current_balance >= 0),
  status text not null default 'active' check (status in ('active','completed','failed')),
  created_at timestamptz not null default now()
);
create table if not exists public.stage_progress (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.challenge_runs(id) on delete cascade,
  stage_no int not null check (stage_no between 1 and 5),
  status text not null default 'locked' check (status in ('locked','active','passed','failed')),
  created_at timestamptz not null default now(),
  unique(run_id,stage_no)
);
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.stage_progress(id) on delete cascade,
  attempt_no int not null check (attempt_no between 1 and 3),
  start_balance numeric(14,2) not null check (start_balance > 0),
  status text not null default 'active' check (status in ('active','failed','passed')),
  created_at timestamptz not null default now(),
  unique(stage_id,attempt_no)
);
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  trade_no int not null check (trade_no between 1 and 50),
  pnl numeric(14,2) not null,
  closed_lot numeric(12,4) not null check (closed_lot > 0),
  created_at timestamptz not null default now(),
  unique(attempt_id,trade_no)
);

alter table public.challenge_runs enable row level security;
alter table public.stage_progress enable row level security;
alter table public.attempts enable row level security;
alter table public.trades enable row level security;

create policy "own runs read" on public.challenge_runs for select using (auth.uid() = user_id);
create policy "own runs insert" on public.challenge_runs for insert with check (auth.uid() = user_id);
create policy "own runs update" on public.challenge_runs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own stages read" on public.stage_progress for select using (exists(select 1 from public.challenge_runs r where r.id=run_id and r.user_id=auth.uid()));
create policy "own stages write" on public.stage_progress for all using (exists(select 1 from public.challenge_runs r where r.id=run_id and r.user_id=auth.uid())) with check (exists(select 1 from public.challenge_runs r where r.id=run_id and r.user_id=auth.uid()));
create policy "own attempts read" on public.attempts for select using (exists(select 1 from public.stage_progress s join public.challenge_runs r on r.id=s.run_id where s.id=stage_id and r.user_id=auth.uid()));
create policy "own attempts write" on public.attempts for all using (exists(select 1 from public.stage_progress s join public.challenge_runs r on r.id=s.run_id where s.id=stage_id and r.user_id=auth.uid())) with check (exists(select 1 from public.stage_progress s join public.challenge_runs r on r.id=s.run_id where s.id=stage_id and r.user_id=auth.uid()));
create policy "own trades read" on public.trades for select using (exists(select 1 from public.attempts a join public.stage_progress s on s.id=a.stage_id join public.challenge_runs r on r.id=s.run_id where a.id=attempt_id and r.user_id=auth.uid()));
create policy "own trades write" on public.trades for all using (exists(select 1 from public.attempts a join public.stage_progress s on s.id=a.stage_id join public.challenge_runs r on r.id=s.run_id where a.id=attempt_id and r.user_id=auth.uid())) with check (exists(select 1 from public.attempts a join public.stage_progress s on s.id=a.stage_id join public.challenge_runs r on r.id=s.run_id where a.id=attempt_id and r.user_id=auth.uid()));

-- Важно: на этом стартовом этапе клиентский интерфейс работает в демонстрационном режиме.
-- Перед публикацией нужно перенести проверку очередности сделок, лимита попыток,
-- переходов между этапами и порога +2% в защищённую серверную функцию (RPC).
