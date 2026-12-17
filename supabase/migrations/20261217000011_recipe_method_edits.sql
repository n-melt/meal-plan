-- Meal Planner v4.5.6: migration 11/13
-- Fresh Supabase project; apply in timestamp order, once.

-- personalEdits.methods[recipeId] = modified method string (up to 20,000 chars).
-- Account-wide. Empty text is an intentional edit; deleting restores original.
-- JS length counts UTF-16 units; char_length counts Unicode code points.
-- Keep the original JS validation in addition to this database limit.
create table public.recipe_method_edits (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    recipe_id text not null check (recipe_id <> ''),
    method text not null check (char_length(method) <= 20000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, recipe_id)
);

alter table public.recipe_method_edits enable row level security;
revoke all privileges on table public.recipe_method_edits from public, anon, authenticated;
grant select, insert, update, delete on table public.recipe_method_edits to authenticated, service_role;

create policy planner_owner on public.recipe_method_edits
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.recipe_method_edits
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.recipe_method_edits
    for each row execute function meal_planner_private.set_row_metadata();
