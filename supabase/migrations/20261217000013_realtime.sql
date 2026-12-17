-- Meal Planner v4.5.6: migration 13/13
-- Fresh Supabase project; apply in timestamp order, once.

-- Private per-user invalidation broadcasts, not public Postgres Changes.
-- Supabase Postgres Changes cannot apply normal row RLS to deleted rows.
-- This sends only a table name/operation to the owner's private channel;
-- the browser re-reads authorized rows through the Data API.
-- No user tables are added to the shared supabase_realtime publication.
-- Prerequisite: hosted Supabase Realtime, including realtime.send(), is present.

-- Only the permanent, authenticated owner can read planner-topic broadcasts.
create policy planner_receive_own_broadcast on realtime.messages
    as permissive for select to authenticated
    using (
        extension = 'broadcast'
        and (select auth.jwt() ->> 'is_anonymous') = 'false'
        and (select realtime.topic()) = 'meal-planner:user:' || (select auth.uid())::text
    );

-- Protect the planner namespace even if another permissive Realtime policy
-- exists or is added later. Other apps' topics are not restricted here.
create policy planner_guard_topic_read on realtime.messages
    as restrictive for select to authenticated
    using (
        pg_catalog.left(coalesce((select realtime.topic()), ''), 18) <> 'meal-planner:user:'
        or (
            extension = 'broadcast'
            and (select auth.jwt() ->> 'is_anonymous') = 'false'
            and (select realtime.topic()) = 'meal-planner:user:' || (select auth.uid())::text
        )
    );

-- Browser clients only receive invalidation notices, never publish them.
-- The trusted database trigger writes through realtime.send().
create policy planner_no_client_broadcast on realtime.messages
    as restrictive for insert to authenticated
    with check (pg_catalog.left(coalesce((select realtime.topic()), ''), 18) <> 'meal-planner:user:');

create function meal_planner_private.broadcast_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare owner_id uuid;
begin
    if tg_op = 'DELETE' then
        owner_id := old.user_id;
    else
        owner_id := new.user_id;
    end if;
    -- Realtime is optional delivery, not the persistent source of truth.
    -- A Realtime delivery error must not prevent a user-data write.
    begin
        perform realtime.send(
            pg_catalog.jsonb_build_object('table', tg_table_name, 'operation', tg_op),
            'planner_changed',
            'meal-planner:user:' || owner_id::text,
            true
        );
    exception when others then
        raise warning 'Meal Planner Realtime notification failed for %: %', tg_table_name, sqlerrm;
    end;
    return null;
end;
$$;
revoke all on function meal_planner_private.broadcast_change() from public, anon, authenticated;

-- Attach to all 12 persistent user tables. This does not affect Auth signup.
-- All row changes within a transaction are delivered after commit, if connected.
do $$
declare table_name text;
begin
    foreach table_name in array array[
        'profiles', 'preferences', 'favorites', 'graveyard', 'meal_selections',
        'meal_presets', 'preparation_transfers', 'shopping_checkmarks',
        'shopping_overrides', 'recipe_ingredient_edits', 'recipe_method_edits', 'browse_filters'
    ] loop
        execute pg_catalog.format(
            'create trigger planner_realtime_notify after insert or update or delete on public.%I for each row execute function meal_planner_private.broadcast_change()',
            table_name
        );
    end loop;
end;
$$;
