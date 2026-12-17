-- Meal Planner v4.5.6: migration 10/13
-- Fresh Supabase project; apply in timestamp order, once.

-- personalEdits.ingredients[ingredientId] = {quantity, quantityMax, unit}.
-- Account-wide. Store quantities at base recipe scale, not scaled portions.
-- Both quantities can be null for an unspecified amount; zero is legitimate.
-- Absence of the row means use the immutable original recipe ingredient.
create table public.recipe_ingredient_edits (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    ingredient_id text not null check (ingredient_id <> ''),
    quantity double precision check (quantity >= 0 and quantity <= 1000000000),
    quantity_max double precision check (quantity_max >= 0 and quantity_max <= 1000000000),
    unit text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, ingredient_id),
    check (quantity_max is null or (quantity is not null and quantity_max >= quantity))
);

alter table public.recipe_ingredient_edits enable row level security;
revoke all privileges on table public.recipe_ingredient_edits from public, anon, authenticated;
grant select, insert, update, delete on table public.recipe_ingredient_edits to authenticated, service_role;

create policy planner_owner on public.recipe_ingredient_edits
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.recipe_ingredient_edits
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.recipe_ingredient_edits
    for each row execute function meal_planner_private.set_row_metadata();
