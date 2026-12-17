-- Meal Planner v4.5.6: migration 09/13
-- Fresh Supabase project; apply in timestamp order, once.

-- personalEdits.shopping[personalPlanKey(data,state)][item.key].
-- Account-wide (NOT ZIP-specific), as in personal-edits.js.
-- The plan key is an exact JSON.stringify string of sorted [recipeId, portion] pairs.
-- Keep the raw key unchanged; long combinations must not become B-tree index keys.
-- The server computes a SHA-256 index key before constraints and upsert matching.
-- Future client upsert onConflict: 'user_id,plan_hash,item_key'. Omit plan_hash
-- from inserted values; compute it client-side only if needed for lookup/delete.
create table public.shopping_overrides (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    plan_key text not null check (plan_key <> ''),
    plan_hash text not null check (plan_hash ~ '^[0-9a-f]{64}$'),
    item_key text not null check (item_key <> ''),
    quantity double precision not null check (quantity >= 0 and quantity <= 1000000000),
    unit text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, plan_hash, item_key)
);

alter table public.shopping_overrides enable row level security;
revoke all privileges on table public.shopping_overrides from public, anon, authenticated;
grant select, insert, update, delete on table public.shopping_overrides to authenticated, service_role;

create policy planner_owner on public.shopping_overrides
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.shopping_overrides
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.shopping_overrides
    for each row execute function meal_planner_private.set_row_metadata();

create function meal_planner_private.set_plan_hash()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.plan_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(new.plan_key, 'UTF8')), 'hex');
    -- Reject the extremely unlikely case where a hash conflict would change
    -- the actual plan associated with an existing row.
    if tg_op = 'UPDATE' and new.plan_hash = old.plan_hash and new.plan_key <> old.plan_key then
        raise exception 'Shopping plan key hash collision';
    end if;
    return new;
end;
$$;
revoke all on function meal_planner_private.set_plan_hash() from public, anon, authenticated;

create trigger planner_plan_hash
    before insert or update on public.shopping_overrides
    for each row execute function meal_planner_private.set_plan_hash();
