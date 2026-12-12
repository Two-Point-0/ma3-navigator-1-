-- Receipt photos from shoppers. Each approved receipt earns points that count toward the same balance as Route King points.
-- Run this once in the Supabase SQL Editor (New query, paste, Run).
create table if not exists public.receipt_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  store text not null,
  branch text,
  purchase_date date not null,
  total_kes numeric(10,2),
  image_path text not null,                   -- file path inside the private Storage bucket "receipts"
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  points_awarded integer not null default 0,  -- set when an admin approves the receipt
  note text,
  created_at timestamptz not null default now()
);
alter table public.receipt_submissions enable row level security;
grant select, insert on public.receipt_submissions to authenticated;
drop policy if exists "Own receipts: read" on public.receipt_submissions;
drop policy if exists "Own receipts: add" on public.receipt_submissions;
create policy "Own receipts: read" on public.receipt_submissions for select to authenticated using (user_id = auth.uid());
create policy "Own receipts: add" on public.receipt_submissions for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and points_awarded = 0);

-- Line items read from the receipt (typed in by an admin now, filled by the receipt reader later).
create table if not exists public.receipt_lines (
  id bigint generated always as identity primary key,
  receipt_id uuid not null references public.receipt_submissions(id) on delete cascade,
  item_name text not null,
  quantity numeric(10,3) default 1,
  unit_price_kes numeric(10,2) not null
);
alter table public.receipt_lines enable row level security;

-- Private bucket for the photos. People can add and see only their own folder.
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
drop policy if exists "Receipts: add own" on storage.objects;
drop policy if exists "Receipts: read own" on storage.objects;
create policy "Receipts: add own" on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Receipts: read own" on storage.objects for select to authenticated using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Points balance now also counts approved receipts.
create or replace function public.my_spendable_points() returns integer language sql security definer set search_path = public as $$
  select greatest(0,
    coalesce((select sum(least(day_total, public.setting_int('points_daily_cap', 2000)))
              from (select sum(points) as day_total from public.route_game_scores where user_id = auth.uid()
                    group by (played_at at time zone 'Africa/Nairobi')::date) d), 0)::integer
    + coalesce((select sum(points_awarded) from public.receipt_submissions where user_id = auth.uid() and status = 'approved'), 0)::integer
    - coalesce((select sum(amount) from public.points_spent where user_id = auth.uid()), 0)::integer);
$$;
revoke all on function public.my_spendable_points() from public, anon;
grant execute on function public.my_spendable_points() to authenticated;

-- To approve a receipt: Table Editor > receipt_submissions > set status = approved and points_awarded = 50 (or whatever you decide).

-- Tour van requests from clients (the "Book a tour van" form on Local and Explore).
-- Tour operators and the Ma3 team read these in the Table Editor (or a future operator page).
create table if not exists public.tour_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  destination text not null,
  travel_date date not null,
  people integer not null default 2 check (people between 1 and 80),
  budget_kes integer,
  phone text not null,
  note text,
  status text not null default 'open' check (status in ('open','matched','closed')),
  created_at timestamptz not null default now()
);
alter table public.tour_requests enable row level security;
grant select, insert on public.tour_requests to authenticated;
drop policy if exists "Own tour requests: read" on public.tour_requests;
drop policy if exists "Own tour requests: add" on public.tour_requests;
create policy "Own tour requests: read" on public.tour_requests for select to authenticated using (user_id = auth.uid());
create policy "Own tour requests: add" on public.tour_requests for insert to authenticated with check (user_id = auth.uid());
