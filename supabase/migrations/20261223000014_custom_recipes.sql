-- v4.5.17: owner-only recipe definitions; public catalog and stable Food IDs unchanged.
-- Apply after the original 13 planner migrations, before creating recipes on a registered account.
create table public.custom_recipes (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    recipe_id text not null check (recipe_id ~ '^C-[0-9a-fA-F-]{36}$'),
    definition jsonb not null check (jsonb_typeof(definition) = 'object' and octet_length(definition::text) <= 200000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, recipe_id)
);
alter table public.custom_recipes enable row level security;
revoke all privileges on table public.custom_recipes from public, anon, authenticated;
grant select, insert, update, delete on table public.custom_recipes to authenticated, service_role;
create policy planner_owner on public.custom_recipes
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
create policy planner_registered_only on public.custom_recipes
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');
create trigger planner_row_metadata before insert or update on public.custom_recipes
    for each row execute function meal_planner_private.set_row_metadata();
create trigger planner_realtime_notify after insert or update or delete on public.custom_recipes
    for each row execute function meal_planner_private.broadcast_change();
