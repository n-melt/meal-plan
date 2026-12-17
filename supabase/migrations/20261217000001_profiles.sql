-- Meal Planner v4.5.6: migration 01/13
-- Fresh Supabase project; apply in timestamp order, once.

-- Shared, non-API schema for triggers and validation helpers.
-- Do not add this schema to the Data API exposed schemas.
create schema meal_planner_private;
revoke all on schema meal_planner_private from public, anon, authenticated;
grant usage on schema meal_planner_private to authenticated, service_role;

-- Metadata is assigned by PostgreSQL, never trusted from the browser.
create function meal_planner_private.set_row_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := pg_catalog.clock_timestamp();
    if tg_op = 'INSERT' then
        new.created_at := new.updated_at;
        new.revision := 1;
    else
        new.created_at := old.created_at;
        new.revision := old.revision + 1;
    end if;
    return new;
end;
$$;
revoke all on function meal_planner_private.set_row_metadata() from public, anon, authenticated;

-- Profile rows are initialized lazily by the future sync client. No trigger on
-- auth.users: a planner-table problem must not block signup or guest login.
-- Auth user metadata remains the canonical username. This is a display copy;
-- it is NOT a login identifier, and deliberately has no separate unique constraint.
-- created_at is profile-row creation time; account creation is auth.users.created_at.
create table public.profiles (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    username text not null default coalesce(nullif(auth.jwt() -> 'user_metadata' ->> 'username', ''), 'Account')
        check (char_length(username) between 3 and 40 and username = btrim(username)),
    active_zip text not null default '' check (active_zip = '' or active_zip ~ '^[0-9]{5}$'),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id)
);

alter table public.profiles enable row level security;
revoke all privileges on table public.profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated, service_role;

create policy planner_owner on public.profiles
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.profiles
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.profiles
    for each row execute function meal_planner_private.set_row_metadata();
