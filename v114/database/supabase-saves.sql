-- LifeQuest AI cloud save table for Supabase Auth users.
-- Run once in Supabase Dashboard -> SQL Editor for the project used by SUPABASE_URL.
-- It does not modify existing tables or the private lifequest_admin schema.

create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.lifequest_set_saves_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists lifequest_saves_updated_at on public.saves;
create trigger lifequest_saves_updated_at
before update on public.saves
for each row execute function public.lifequest_set_saves_updated_at();

alter table public.saves enable row level security;

-- Default-deny all roles, then grant the minimum rights needed by authenticated players.
revoke all on table public.saves from public, anon, authenticated;
grant select, insert, update on table public.saves to authenticated;

drop policy if exists lifequest_saves_select_own on public.saves;
create policy lifequest_saves_select_own
on public.saves for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists lifequest_saves_insert_own on public.saves;
create policy lifequest_saves_insert_own
on public.saves for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists lifequest_saves_update_own on public.saves;
create policy lifequest_saves_update_own
on public.saves for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- No DELETE grant or policy: deleting a cloud save is not exposed by this game build.

-- Restrictive guard applies even if a pre-existing permissive policy is broader.
-- Does not change player records or remove unrelated policies.
drop policy if exists lifequest_saves_owner_guard on public.saves;
create policy lifequest_saves_owner_guard on public.saves
as restrictive for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
