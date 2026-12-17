-- Meal Planner v4.5.6: migration 06/13
-- Fresh Supabase project; apply in timestamp order, once.

-- Saved meal sets contain ordered recipe IDs, a portions map, and a transfer array.
-- Match the current JS clean() and cleanTransfers() shapes without rewriting
-- immutable recipe data into the database.
create function meal_planner_private.valid_portions(input_value jsonb)
returns boolean
language plpgsql immutable strict
set search_path = ''
as $$
declare v jsonb;
begin
    if pg_catalog.jsonb_typeof(input_value) <> 'object' then return false; end if;
    for v in select e.value from pg_catalog.jsonb_each(input_value) as e loop
        if pg_catalog.jsonb_typeof(v) <> 'number' then return false; end if;
        if (v #>> '{}')::numeric <= 0 or (v #>> '{}')::numeric > 1000 then
            return false;
        end if;
    end loop;
    return true;
end;
$$;

create function meal_planner_private.valid_transfers(input_value jsonb)
returns boolean
language plpgsql immutable strict
set search_path = ''
as $$
declare
    v jsonb;
    seen text[] := '{}'::text[];
    ingredient text;
begin
    if pg_catalog.jsonb_typeof(input_value) <> 'array' then return false; end if;
    for v in select e.value from pg_catalog.jsonb_array_elements(input_value) as e(value) loop
        if pg_catalog.jsonb_typeof(v) <> 'object'
            or pg_catalog.jsonb_typeof(v -> 'edgeId') is distinct from 'string'
            or pg_catalog.jsonb_typeof(v -> 'ingredientId') is distinct from 'string' then
            return false;
        end if;
        ingredient := v ->> 'ingredientId';
        if ingredient = any(seen) then return false; end if;
        seen := pg_catalog.array_append(seen, ingredient);
    end loop;
    return true;
end;
$$;

revoke all on function meal_planner_private.valid_portions(jsonb) from public, anon, authenticated;
revoke all on function meal_planner_private.valid_transfers(jsonb) from public, anon, authenticated;
grant execute on function meal_planner_private.valid_portions(jsonb) to authenticated, service_role;
grant execute on function meal_planner_private.valid_transfers(jsonb) to authenticated, service_role;

create table public.meal_presets (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    preset_id text not null check (preset_id <> ''),
    name text not null check (char_length(name) between 1 and 100 and btrim(name) <> ''),
    position integer not null default 0 check (position >= 0),
    selected_recipe_ids text[] not null default '{}'::text[] check (array_position(selected_recipe_ids, null) is null),
    portions jsonb not null default '{}'::jsonb check (meal_planner_private.valid_portions(portions)),
    prep_transfers jsonb not null default '[]'::jsonb check (meal_planner_private.valid_transfers(prep_transfers)),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code, preset_id)
);

alter table public.meal_presets enable row level security;
revoke all privileges on table public.meal_presets from public, anon, authenticated;
grant select, insert, update, delete on table public.meal_presets to authenticated, service_role;

create policy planner_owner on public.meal_presets
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.meal_presets
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.meal_presets
    for each row execute function meal_planner_private.set_row_metadata();
