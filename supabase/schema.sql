-- =========================================================
-- Masrofy (مصروفاتي) — Supabase Schema & Row Level Security
-- شغّل هذا الكود مرة واحدة فقط في Supabase -> SQL Editor
-- =========================================================

create table if not exists public.masrofy_vault (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.masrofy_vault enable row level security;

drop policy if exists "Users can read own vault" on public.masrofy_vault;
create policy "Users can read own vault"
  on public.masrofy_vault
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own vault" on public.masrofy_vault;
create policy "Users can insert own vault"
  on public.masrofy_vault
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own vault" on public.masrofy_vault;
create policy "Users can update own vault"
  on public.masrofy_vault
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
