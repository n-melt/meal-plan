-- Meal Planner v4.5.6: migration 04/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.graveyard: ordered string recipe IDs, scoped to ZIP.
-- A row denotes a buried recipe. Resurrect = delete.
-- Burying also removes the selection and clears checkmarks in the current JS;
-- the future sync client must coordinate those changes as a single action.
create table public.graveyard (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    recipe_id text not null check (recipe_id <> ''),
    position integer not null default 0 check (position >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, recipe_id)
);

alter table public.graveyard enable row level security;
revoke all privileges on table public.graveyard from public, anon, authenticated;
grant select, insert, update, delete on table public.graveyard to authenticated, service_role;

create policy planner_owner on public.graveyard
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.graveyard
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.graveyard
    for each row execute function meal_planner_private.set_row_metadata();
