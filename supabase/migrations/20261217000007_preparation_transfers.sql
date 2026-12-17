-- Meal Planner v4.5.6: migration 07/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.prepTransfers: {edgeId, ingredientId}. One edge per ingredient.
-- Preset copies belong to meal_presets.prep_transfers, not this active table.
create table public.preparation_transfers (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    ingredient_id text not null check (ingredient_id <> ''),
    edge_id text not null check (edge_id <> ''),
    position integer not null default 0 check (position >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, ingredient_id)
);

alter table public.preparation_transfers enable row level security;
revoke all privileges on table public.preparation_transfers from public, anon, authenticated;
grant select, insert, update, delete on table public.preparation_transfers to authenticated, service_role;

create policy planner_owner on public.preparation_transfers
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.preparation_transfers
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.preparation_transfers
    for each row execute function meal_planner_private.set_row_metadata();
