-- BREATHE / Momo Studios — Supabase schema
-- Run this entire file in Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);
create table if not exists public.mood_checkins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  mood text not null check (mood in ('good','happy','okay','sad','anxious','overwhelmed')),
  created_at timestamptz not null default now()
);
create table if not exists public.journal_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.activity_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  event text not null,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.mood_checkins enable row level security;
alter table public.journal_entries enable row level security;
alter table public.activity_events enable row level security;
create or replace function public.is_breathe_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
create policy "profile owner reads own" on public.profiles for select to authenticated using (id=auth.uid() or public.is_breathe_admin());
create policy "profile owner inserts own" on public.profiles for insert to authenticated with check (id=auth.uid() and role='user');
create policy "profile owner updates own" on public.profiles for update to authenticated using (id=auth.uid() and role='user') with check (id=auth.uid() and role='user');
create policy "moods private to owner" on public.mood_checkins for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "journals private to owner" on public.journal_entries for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "events private to owner" on public.activity_events for select to authenticated using (user_id=auth.uid());
create or replace function public.breathe_admin_stats()
returns json language plpgsql security definer set search_path=public
as $$
begin
 if not public.is_breathe_admin() then raise exception 'Admin access required'; end if;
 return json_build_object(
  'users',(select count(*) from public.profiles),
  'mood_checkins',(select count(*) from public.mood_checkins),
  'journal_entries',(select count(*) from public.journal_entries),
  'recent_signups',(select coalesce(json_agg(x),'[]'::json) from (select email,created_at from public.profiles order by created_at desc limit 12) x)
 );
end; $$;
grant execute on function public.breathe_admin_stats() to authenticated;
-- After creating your own account, promote that account to admin manually:
-- update public.profiles set role='admin' where email='YOUR_ADMIN_EMAIL';
