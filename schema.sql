-- =====================================================================
-- Spaza Finder: database schema
--
-- Run this once in the Supabase SQL Editor on a NEW project.
-- It creates the tables, the Row Level Security rules and one function.
-- =====================================================================


-- ---------------------------------------------------------------------
-- shops: one row per spaza or tuck shop
-- ---------------------------------------------------------------------
create table public.shops (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  description     text,
  hours_from      time not null,
  hours_to        time not null,
  lat             double precision not null,
  lng             double precision not null,
  address_consent boolean not null default false,
  -- filled in by the database from the logged-in user, never sent by the browser
  added_by        uuid references auth.users(id) default auth.uid(),
  -- soft delete: removing a shop sets this instead of erasing the row
  deleted_at      timestamptz,
  created_at      timestamptz default now()
);

alter table public.shops enable row level security;

-- Anyone can read shops that have not been removed.
-- Owners can still see their own removed shops, which the "Remove" button needs.
create policy "anyone can read active shops"
  on public.shops for select
  using (deleted_at is null or auth.uid() = added_by);

-- Only signed-in users can add a shop, and only as themselves.
create policy "signed-in users can add"
  on public.shops for insert to authenticated
  with check (auth.uid() = added_by);

-- Owners can update their own shops (this is how "Remove this shop" works).
create policy "owners can update their shops"
  on public.shops for update to authenticated
  using (auth.uid() = added_by)
  with check (auth.uid() = added_by);

-- There is deliberately NO delete policy: nobody can hard-delete through the API.
-- To erase a row permanently, do it yourself in the Supabase dashboard.


-- ---------------------------------------------------------------------
-- reports: users flag shops that are closed, wrong, duplicated, etc.
-- ---------------------------------------------------------------------
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  reason      text not null check (reason in (
                'closed', 'wrong_location', 'duplicate',
                'false_info', 'owner_request', 'other')),
  details     text check (char_length(details) <= 500),
  reported_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz default now(),
  -- one report per person per shop
  unique (shop_id, reported_by)
);

alter table public.reports enable row level security;

-- Signed-in users can send a report. There is deliberately NO read policy,
-- so reports cannot be read through the API. Only the project owner can read them.
create policy "signed-in users can report"
  on public.reports for insert to authenticated
  with check (auth.uid() = reported_by);


-- ---------------------------------------------------------------------
-- site_stats: a single-row visit counter (optional)
-- ---------------------------------------------------------------------
create table public.site_stats (
  id     int primary key default 1 check (id = 1),
  visits bigint not null default 0
);
insert into public.site_stats (id, visits) values (1, 0);

-- No policies on purpose: the table can only be changed through the function below.
alter table public.site_stats enable row level security;

-- Runs with the owner's rights, so visitors can raise the number
-- without being able to edit the table.
create or replace function public.record_visit(is_new_visitor boolean)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  total bigint;
begin
  if is_new_visitor then
    update public.site_stats set visits = visits + 1 where id = 1 returning visits into total;
  else
    select visits into total from public.site_stats where id = 1;
  end if;
  return total;
end;
$$;

grant execute on function public.record_visit(boolean) to anon, authenticated;


-- ---------------------------------------------------------------------
-- Handy queries for the site owner (run them in the SQL Editor)
-- ---------------------------------------------------------------------

-- Review reports, newest first:
--   select r.created_at, s.name, r.reason, r.details, s.id as shop_id
--   from public.reports r
--   join public.shops s on s.id = r.shop_id
--   order by r.created_at desc;

-- Hide a shop from the map:
--   update public.shops set deleted_at = now() where id = 'PASTE-SHOP-ID-HERE';

-- Reset the visit counter after testing:
--   update public.site_stats set visits = 0;
