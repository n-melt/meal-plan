-- Meal Planner v4.5.6: migration 08/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.checked: map from exact shoppingCheckId(item) string to boolean.
-- Preserve false values as well as true. Do not parse/restringify the key.
-- Key = JSON.stringify([item.key, item.quantity, offer.storeId,
--                        offer.source, offer.quantity, offer.unit]).
-- ZIP-specific. Clearing the current plan's checkmarks deletes all rows for that ZIP.
create table public.shopping_checkmarks (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    check_id text not null check (check_id <> ''),
    is_checked boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, check_id)
);

alter table public.shopping_checkmarks enable row level security;
revoke all privileges on table public.shopping_checkmarks from public, anon, authenticated;
grant select, insert, update, delete on table public.shopping_checkmarks to authenticated, service_role;

create policy planner_owner on public.shopping_checkmarks
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.shopping_checkmarks
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.shopping_checkmarks
    for each row execute function meal_planner_private.set_row_metadata();
