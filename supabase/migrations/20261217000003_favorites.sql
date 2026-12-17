-- Meal Planner v4.5.6: migration 03/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.favorites: ordered string recipe IDs, scoped to ZIP in v4.5.6.
-- A row denotes a star. Unstar = delete. IDs refer to the GitHub recipe data.
create table public.favorites (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    recipe_id text not null check (recipe_id <> ''),
    position integer not null default 0 check (position >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, recipe_id)
);

alter table public.favorites enable row level security;
revoke all privileges on table public.favorites from public, anon, authenticated;
grant select, insert, update, delete on table public.favorites to authenticated, service_role;

create policy planner_owner on public.favorites
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.favorites
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.favorites
    for each row execute function meal_planner_private.set_row_metadata();
