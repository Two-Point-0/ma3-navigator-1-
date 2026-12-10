-- "Click to link" buttons: one row per page. The app shows image_url (a picture of the real web page) and opens link_url when tapped.
-- key examples:  sgr   |   local:<business id>   (the id is in the local_businesses table)
create table if not exists public.page_links (
  key text primary key,
  title text not null,
  link_url text,
  image_url text,           -- full https link, OR a file path inside the Storage bucket "posters" (for example sgr/booking-page.png)
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.page_links enable row level security;
grant select on public.page_links to anon, authenticated;
drop policy if exists "Anyone can read active page links" on public.page_links;
create policy "Anyone can read active page links" on public.page_links for select to anon, authenticated using (active = true);

-- Starting row for the SGR page. Change link_url / image_url in the Table Editor whenever you like.
insert into public.page_links (key, title, link_url, image_url)
values ('sgr', 'Kenya Railways SGR booking', 'https://metickets.krc.co.ke', null)
on conflict (key) do nothing;
