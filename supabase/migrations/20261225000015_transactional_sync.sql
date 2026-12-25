-- Meal Planner 4.5.18. Apply after migration 14. No existing data is deleted.
-- Existing clients can still read/write; reload ALL clients to obtain new guarantees.
begin;

create table if not exists public.planner_sync_history (
    user_id uuid not null references auth.users(id) on delete cascade,
    operation_id text not null check (operation_id ~ '^[0-9a-f]{64}$'),
    device_id text not null check (char_length(device_id) between 1 and 100),
    server_revision bigint not null check (server_revision > 0),
    accepted_at timestamptz not null default clock_timestamp(),
    operation jsonb not null,
    outcome text not null check (outcome in ('applied','merged','superseded','no_change','rejected','held')),
    previous_value jsonb,
    resulting_value jsonb,
    detail text not null default '',
    primary key (user_id, operation_id),
    unique (user_id, server_revision)
);
alter table public.planner_sync_history enable row level security;
revoke all on public.planner_sync_history from public, anon, authenticated;
grant select on public.planner_sync_history to authenticated, service_role;
drop policy if exists planner_history_owner on public.planner_sync_history;
create policy planner_history_owner on public.planner_sync_history for select to authenticated
    using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'is_anonymous') = 'false');

-- A registered owner's ID is derived only from the verified JWT, never from input.
create or replace function meal_planner_private.sync_owner()
returns uuid language plpgsql stable set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
    if owner_id is null or coalesce(auth.jwt()->>'is_anonymous','true') <> 'false' then
        raise exception 'Registered account required' using errcode = '42501';
    end if;
    return owner_id;
end;
$$;
revoke all on function meal_planner_private.sync_owner() from public, anon, authenticated;

-- Three-way merge for JSON objects; arrays and scalar values are absolute edits.
-- Only locally changed keys are applied. The last accepted conflicting scalar wins.
create or replace function meal_planner_private.sync_merge_json(base jsonb, wanted jsonb, current_value jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare result jsonb := current_value; k text; b jsonb; w jsonb; c jsonb;
begin
    if wanted is not distinct from base then return current_value; end if;
    if current_value is not distinct from base then return wanted; end if;
    if jsonb_typeof(base) = 'object' and jsonb_typeof(wanted) = 'object' and jsonb_typeof(current_value) = 'object' then
        for k in select key from jsonb_object_keys(base || wanted) as keys(key) loop
            b := base->k; w := wanted->k; c := current_value->k;
            if w is not distinct from b then continue; end if;
            if w is null then result := result - k;
            else result := jsonb_set(result, array[k], coalesce(meal_planner_private.sync_merge_json(b,w,c), 'null'::jsonb), true);
            end if;
        end loop;
        return result;
    end if;
    return wanted;
end;
$$;
revoke all on function meal_planner_private.sync_merge_json(jsonb,jsonb,jsonb) from public, anon, authenticated;

-- One RPC = one transaction. History and data commit together. Account lock
-- serializes current clients. Row locks also protect existing rows from legacy writes.
-- All identifiers are allowlisted; every lookup/update is restricted to auth.uid().
create or replace function public.planner_apply_operation(p_id text, p_device text, p_operation jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    owner_id uuid := meal_planner_private.sync_owner();
    t text := p_operation->>'table';
    b jsonb := nullif(p_operation->'before','null'::jsonb);
    a jsonb := nullif(p_operation->'after','null'::jsonb);
    k jsonb; row_key jsonb; c jsonb; r jsonb; stored jsonb; v jsonb;
    keys text[]; cols text[]; fields text; col text;
    outcome text := 'applied'; detail text := ''; rev bigint;
    previous public.planner_sync_history%rowtype;
    strict_mode boolean := coalesce(p_operation->>'strict','false') = 'true';
    is_virtual boolean := coalesce(p_operation->>'virtual','false') = 'true';
    is_move boolean := coalesce(p_operation->>'kind','') = 'move';
    is_hold boolean := coalesce(p_operation->>'kind','') = 'hold';
    old_order text[]; new_order text[]; remaining text[]; moving text; anchor text; z text;
    position_value integer; before_order jsonb; after_order jsonb;
    chosen boolean; old_chosen boolean;
begin
    if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_device is null or char_length(p_device) not between 1 and 100
       or p_operation is null or jsonb_typeof(p_operation) <> 'object' or octet_length(p_operation::text) > 1000000 then
        raise exception 'Invalid operation envelope' using errcode='22023';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('meal-planner-sync:' || owner_id::text, 0));
    select * into previous from public.planner_sync_history where user_id=owner_id and operation_id=p_id;
    if found then
        if previous.operation is distinct from p_operation then raise exception 'Operation ID reused with different content' using errcode='22023'; end if;
        return jsonb_build_object('outcome',previous.outcome,'detail',previous.detail,'revision',previous.server_revision,'previous',previous.previous_value,'result',previous.resulting_value,'duplicate',true);
    end if;
    select coalesce(max(server_revision),0)+1 into rev from public.planner_sync_history where user_id=owner_id;
    -- Catch only deterministic validation/constraint failures. Network, schema,
    -- deadlock, timeout and infrastructure failures roll back and remain retryable.
    begin
        if is_hold then
            -- A dependent operation is retained without executing it. The original
            -- operation is included in the envelope for recovery on any device.
            outcome := 'held'; detail := 'Dependency failed; original request retained for recovery';
        elsif is_move then
            if t <> 'meal_selections' or p_operation->>'user_id' is distinct from owner_id::text then
                raise exception 'Invalid meal move owner or table' using errcode='22023';
            end if;
            z := p_operation->>'zip_code'; moving := p_operation->>'recipe_id';
            if z is null or (z <> '' and z !~ '^[0-9]{5}$') or moving is null or moving = '' then raise exception 'Invalid move' using errcode='22023'; end if;
            select coalesce(array_agg(recipe_id order by selected_position,recipe_id),'{}'::text[]) into old_order
                from public.meal_selections where user_id=owner_id and zip_code=z and selected;
            c := to_jsonb(old_order); r := c;
            if strict_mode and c is distinct from p_operation->'base_order' then
                outcome := 'superseded'; detail := 'Undo skipped: meal order changed elsewhere';
            elsif not (moving = any(old_order)) then
                outcome := 'superseded'; detail := 'Meal was removed; move not applied';
            else
                remaining := array_remove(old_order,moving);
                anchor := p_operation->>'before_id';
                position_value := array_position(remaining,anchor);
                if position_value is null then
                    anchor := p_operation->>'after_id';
                    position_value := array_position(remaining,anchor);
                    if position_value is not null then position_value := position_value+1;
                    elsif p_operation->>'before_id' is null and p_operation->>'after_id' is null then position_value := 1;
                    else position_value := cardinality(remaining)+1; end if;
                end if;
                new_order := coalesce(remaining[1:position_value-1],'{}'::text[]) || array[moving] || coalesce(remaining[position_value:cardinality(remaining)],'{}'::text[]);
                r := to_jsonb(new_order);
                if r is not distinct from c then outcome := 'no_change';
                else
                    update public.meal_selections m set selected_position = ord.n-1
                    from unnest(new_order) with ordinality as ord(recipe,n)
                    where m.user_id=owner_id and m.zip_code=z and m.selected and m.recipe_id=ord.recipe and m.selected_position is distinct from (ord.n-1)::integer;
                    if c is distinct from p_operation->'base_order' then outcome := 'merged'; detail := 'Move applied to current order'; end if;
                end if;
            end if;
        else
            -- Keys and writable columns are explicit. Metadata is never client-set.
            case t
              when 'profiles' then keys:=array['user_id']; cols:=keys||array['username','active_zip'];
              when 'preferences' then keys:=array['user_id','zip_code']; cols:=keys||array['theme','stores','group_by_store','show_prices','keep_awake','checked_to_bottom','meal_tree'];
              when 'browse_filters' then keys:=array['user_id','zip_code']; cols:=keys||array['tags','search','starred_only'];
              when 'favorites' then keys:=array['user_id','zip_code','recipe_id']; cols:=keys||array['position'];
              when 'graveyard' then keys:=array['user_id','zip_code','recipe_id']; cols:=keys||array['position'];
              when 'meal_selections' then keys:=array['user_id','zip_code','recipe_id']; cols:=keys||array['selected','selected_position','portion'];
              when 'meal_presets' then keys:=array['user_id','zip_code','preset_id']; cols:=keys||array['name','position','selected_recipe_ids','portions','prep_transfers'];
              when 'preparation_transfers' then keys:=array['user_id','zip_code','ingredient_id']; cols:=keys||array['edge_id','position'];
              when 'shopping_checkmarks' then keys:=array['user_id','zip_code','check_id']; cols:=keys||array['is_checked'];
              when 'shopping_overrides' then keys:=array['user_id','plan_key','item_key']; cols:=keys||array['quantity','unit'];
              when 'recipe_ingredient_edits' then keys:=array['user_id','ingredient_id']; cols:=keys||array['quantity','quantity_max','unit'];
              when 'recipe_method_edits' then keys:=array['user_id','recipe_id']; cols:=keys||array['method'];
              when 'custom_recipes' then keys:=array['user_id','recipe_id']; cols:=keys||array['definition'];
              else raise exception 'Unknown synchronization table' using errcode='22023';
            end case;
            if b is null and a is null then raise exception 'Empty operation' using errcode='22023'; end if;
            foreach v in array array[b,a] loop
                if v is null then continue; end if;
                if jsonb_typeof(v) <> 'object' or v->>'user_id' is distinct from owner_id::text or not (v ?& cols) or (v - cols) <> '{}'::jsonb then
                    raise exception 'Invalid operation columns or owner' using errcode='22023';
                end if;
            end loop;
            k := coalesce(a,b); row_key := '{}'::jsonb;
            foreach col in array keys loop
                if k->col is null or k->col = 'null'::jsonb or (b is not null and a is not null and b->col is distinct from a->col) then
                    raise exception 'Invalid or changed row key' using errcode='22023';
                end if;
                row_key := row_key || jsonb_build_object(col,k->col);
            end loop;
            execute format('select to_jsonb(t) from public.%I t where t.user_id=$1 and to_jsonb(t) @> $2 for update',t) into stored using owner_id,row_key;
            c := stored - array['created_at','updated_at','revision','plan_hash']; r := c;
            if strict_mode and (case when t='meal_selections' then c-'selected_position' is distinct from b-'selected_position' else c is distinct from b end) and not (is_virtual and c is null) then
                outcome:='superseded'; detail:='Undo skipped: record changed elsewhere';
            elsif c is not distinct from a then outcome:='no_change';
            elsif a is null then
                r:=null; if c is distinct from b then outcome:='merged'; detail:='Removal retained; prior value archived'; end if;
            elsif c is null then
                if b is not null and not is_virtual then outcome:='superseded'; detail:='Record removed on another device; edit retained in history';
                else r:=a; end if;
            elsif b is null then
                -- Simultaneous creation: keep an existing membership/profile;
                -- for scalar overrides the new explicitly requested value wins.
                if t in ('profiles','favorites','graveyard') then outcome:='no_change';
                elsif t='meal_selections' then
                    r:=c || jsonb_build_object('selected', (c->>'selected')::boolean or (a->>'selected')::boolean,
                        'portion', coalesce(nullif(a->'portion','null'::jsonb),c->'portion'));
                    outcome:='merged'; detail:='Concurrent selection merged';
                else r:=c||a; outcome:='merged'; detail:='Concurrent creation; latest accepted value retained'; end if;
            else
                r:=meal_planner_private.sync_merge_json(b,a,c);
                if c is distinct from b then outcome:='merged'; detail:='Compatible changes merged; latest accepted conflicting values retained'; end if;
            end if;
            -- Membership and position are separate. Insertions append; only move
            -- operations reposition existing meals. No stale index overwrites.
            if t='meal_selections' and r is not null and outcome not in ('superseded','no_change') then
                chosen:=coalesce((r->>'selected')::boolean,false);
                old_chosen:=coalesce((c->>'selected')::boolean,false);
                if chosen then
                    if old_chosen then position_value:=(c->>'selected_position')::integer;
                    else select coalesce(max(selected_position),-1)+1 into position_value from public.meal_selections where user_id=owner_id and zip_code=r->>'zip_code' and selected; end if;
                    r:=jsonb_set(r,'{selected_position}',to_jsonb(position_value));
                else
                    r:=jsonb_set(r,'{selected_position}','null'::jsonb);
                    if r->'portion'='null'::jsonb then r:=null; end if;
                end if;
            end if;
            if t='meal_selections' and b->>'selected'='true' and a->>'selected'='true'
               and a->'selected_position' is distinct from b->'selected_position' and not (p_operation ? 'protocol') then
                if outcome not in ('superseded','rejected') then
                    outcome:='merged'; detail:='Legacy queued order retained in history; reapply order using updated planner';
                end if;
            end if;
            -- Unit and amount form an inseparable pair when units changed.
            if t in ('shopping_overrides','recipe_ingredient_edits') and r is not null and a is not null and b is not null and c is not null and outcome='merged'
               and (a->'unit' is distinct from b->'unit' or c->'unit' is distinct from b->'unit') then
                if a->'unit' is distinct from b->'unit' or a->'quantity' is distinct from b->'quantity' or a->'quantity_max' is distinct from b->'quantity_max' then
                    r:=r||jsonb_build_object('unit',a->'unit','quantity',a->'quantity');
                    if t='recipe_ingredient_edits' then r:=r||jsonb_build_object('quantity_max',a->'quantity_max'); end if;
                    detail:='Quantity and unit kept together; previous value archived';
                end if;
            end if;
            if r is not distinct from c then if outcome='applied' then outcome:='no_change'; end if;
            elsif r is null then
                execute format('delete from public.%I t where t.user_id=$1 and to_jsonb(t) @> $2',t) using owner_id,row_key;
            else
                select string_agg(format('%I',x),',') into fields from unnest(cols) as x;
                if c is null then
                    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1)',t,fields,fields,t) using r;
                else
                    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I,$3)) where t.user_id=$1 and to_jsonb(t) @> $2',t,fields,fields,t) using owner_id,row_key,r;
                end if;
            end if;
            if t='meal_selections' and r is distinct from c then
                with ordered as (select recipe_id,row_number() over(order by selected_position,recipe_id)-1 as pos
                    from public.meal_selections where user_id=owner_id and zip_code=k->>'zip_code' and selected)
                update public.meal_selections m set selected_position=ordered.pos::integer
                from ordered where m.user_id=owner_id and m.zip_code=k->>'zip_code' and m.recipe_id=ordered.recipe_id
                  and m.selected_position is distinct from ordered.pos::integer;
            end if;
        end if;
    exception when data_exception or integrity_constraint_violation then
        outcome:='rejected'; detail:=SQLSTATE||': '||SQLERRM; r:=c;
    end;
    insert into public.planner_sync_history(user_id,operation_id,device_id,server_revision,operation,outcome,previous_value,resulting_value,detail)
        values(owner_id,p_id,p_device,rev,p_operation,outcome,c,r,detail);
    return jsonb_build_object('outcome',outcome,'detail',detail,'revision',rev,'previous',c,'result',r,'duplicate',false);
end;
$$;
revoke all on function public.planner_apply_operation(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.planner_apply_operation(text,text,jsonb) to authenticated;


-- Legacy authenticated writers acquire the same lock before row locks, avoiding
-- races between a snapshot and a direct PostgREST write during rollout.
create or replace function meal_planner_private.sync_legacy_writer_lock()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is not null then
        perform pg_advisory_xact_lock(hashtextextended('meal-planner-sync:'||auth.uid()::text,0));
    end if;
    return null;
end;
$$;
revoke all on function meal_planner_private.sync_legacy_writer_lock() from public, anon, authenticated;
do $$
declare table_name text;
begin
    foreach table_name in array array['profiles','preferences','browse_filters','favorites','graveyard','meal_selections','meal_presets','preparation_transfers','shopping_checkmarks','shopping_overrides','recipe_ingredient_edits','recipe_method_edits','custom_recipes'] loop
        execute format('drop trigger if exists planner_sync_writer_lock on public.%I',table_name);
        execute format('create trigger planner_sync_writer_lock before insert or update or delete on public.%I for each statement execute function meal_planner_private.sync_legacy_writer_lock()',table_name);
    end loop;
end;
$$;

-- A single consistent account snapshot replaces 13 separate paginated requests.
create or replace function public.planner_sync_snapshot()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner_id uuid:=meal_planner_private.sync_owner(); result jsonb;
begin
    perform pg_advisory_xact_lock_shared(hashtextextended('meal-planner-sync:'||owner_id::text,0));
    select jsonb_build_object('rows',coalesce(jsonb_agg(jsonb_build_object('table',q.name,'row',q.val)),'[]'::jsonb),
        'revision',coalesce((select max(server_revision) from public.planner_sync_history where user_id=owner_id),0),
        'history', (select count(*) from public.planner_sync_history where user_id=owner_id and outcome in ('merged','superseded','rejected','held')))
      into result from (
        select 'profiles' as name,to_jsonb(t) as val from public.profiles t where user_id=owner_id
        union all select 'preferences',to_jsonb(t) from public.preferences t where user_id=owner_id
        union all select 'favorites',to_jsonb(t) from public.favorites t where user_id=owner_id
        union all select 'graveyard',to_jsonb(t) from public.graveyard t where user_id=owner_id
        union all select 'meal_selections',to_jsonb(t) from public.meal_selections t where user_id=owner_id
        union all select 'meal_presets',to_jsonb(t) from public.meal_presets t where user_id=owner_id
        union all select 'preparation_transfers',to_jsonb(t) from public.preparation_transfers t where user_id=owner_id
        union all select 'shopping_checkmarks',to_jsonb(t) from public.shopping_checkmarks t where user_id=owner_id
        union all select 'shopping_overrides',to_jsonb(t) from public.shopping_overrides t where user_id=owner_id
        union all select 'recipe_ingredient_edits',to_jsonb(t) from public.recipe_ingredient_edits t where user_id=owner_id
        union all select 'recipe_method_edits',to_jsonb(t) from public.recipe_method_edits t where user_id=owner_id
        union all select 'custom_recipes',to_jsonb(t) from public.custom_recipes t where user_id=owner_id
        union all select 'browse_filters',to_jsonb(t) from public.browse_filters t where user_id=owner_id
      ) q;
    return result;
end;
$$;
revoke all on function public.planner_sync_snapshot() from public, anon, authenticated;
grant execute on function public.planner_sync_snapshot() to authenticated;
notify pgrst, 'reload schema';
commit;
