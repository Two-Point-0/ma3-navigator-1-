-- Let players redeem Route King points for a local business listing.
-- Points are promotional credits only: they have no cash value and cannot be withdrawn.
insert into public.app_settings (key, value) values ('listing_points_per_kes', '100') on conflict (key) do nothing;

create or replace function public.activate_local_business_with_points(p_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  business public.local_businesses%rowtype;
  fee integer;
  cost integer;
  available integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into business from public.local_businesses where id = p_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Business not found'; end if;
  select fee_kes into fee from public.local_plans where page_type = public.local_page_type(business.category);
  if fee is null then raise exception 'Listing plan is unavailable'; end if;
  cost := fee * public.setting_int('listing_points_per_kes', 100);
  available := public.my_spendable_points();
  if available < cost then raise exception 'This listing needs % points; your balance is %', cost, available; end if;
  update public.local_businesses
    set status = 'active', paid_until = greatest(coalesce(paid_until, now()), now()) + interval '30 days', payment_ref = 'route-points'
    where id = p_id and owner_id = auth.uid();
  insert into public.points_spent (user_id, amount, reason)
    values (auth.uid(), cost, 'local business listing ' || p_id::text);
  return available - cost;
end;
$$;
revoke all on function public.activate_local_business_with_points(uuid) from public, anon;
grant execute on function public.activate_local_business_with_points(uuid) to authenticated;
