-- Meal Planner v4.5.6: migration 05/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.selected + state.portions. There is no historical week/date ID in v4.5.6.
-- One row per recipe in the union of the selected array and portions map.
-- Keep an unselected recipe's explicit portion setting (if any).
-- Null portion means the JS recipe default; not zero. Portion is a serving
-- count or a batch count depending on the static recipe's servings field.
-- Sort selected rows by selected_position, then recipe_id as a stable tiebreaker.
create table public.meal_selections (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    recipe_id text not null check (recipe_id <> ''),
    selected boolean not null default true,
    selected_position integer check (selected_position >= 0),
    portion double precision check (portion > 0 and portion <= 1000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, recipe_id),
    check (selected = (selected_position is not null)),
    check (selected or portion is not null)
);

alter table public.meal_selections enable row level security;
revoke all privileges on table public.meal_selections from public, anon, authenticated;
grant select, insert, update, delete on table public.meal_selections to authenticated, service_role;

create policy planner_owner on public.meal_selections
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.meal_selections
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.meal_selections
    for each row execute function meal_planner_private.set_row_metadata();
