-- DAFTARI OPTIONAL CLOUD BACKUP — Supabase SQL Editor-এ একবার চালান
-- এটি শুধু অনলাইন ব্যাকআপ টেবিল তৈরি করে; ফোনের লোকাল ডেটাবেজ আলাদা থাকবে।
create table if not exists public.daftari_cloud_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  backup jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.daftari_cloud_backups enable row level security;

drop policy if exists "Users can read own Daftari backup" on public.daftari_cloud_backups;
create policy "Users can read own Daftari backup"
on public.daftari_cloud_backups for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "Users can insert own Daftari backup" on public.daftari_cloud_backups;
create policy "Users can insert own Daftari backup"
on public.daftari_cloud_backups for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "Users can update own Daftari backup" on public.daftari_cloud_backups;
create policy "Users can update own Daftari backup"
on public.daftari_cloud_backups for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

grant select, insert, update on public.daftari_cloud_backups to authenticated;
