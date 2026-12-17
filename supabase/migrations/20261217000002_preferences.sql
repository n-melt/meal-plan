-- Meal Planner v4.5.6: migration 02/13
-- Fresh Supabase project; apply in timestamp order, once.

-- preferences.js: empty(), clean(), read(), write(). One row per user/ZIP.
-- Fixed appearance='16bit', backgroundMotion=true and boxOpacity=75 stay in JS.
create table public.preferences (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    theme text not null default 'autumn' check (theme in ('autumn', 'winter')),
    stores text[] not null default '{}'::text[] check (array_position(stores, null) is null),
    group_by_store boolean not null default true,
    show_prices boolean not null default true,
    keep_awake boolean not null default false,
    checked_to_bottom boolean not null default false,
    meal_tree boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code)
);

alter table public.preferences enable row level security;
revoke all privileges on table public.preferences from public, anon, authenticated;
grant select, insert, update, delete on table public.preferences to authenticated, service_role;

create policy planner_owner on public.preferences
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.preferences
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.preferences
    for each row execute function meal_planner_private.set_row_metadata();
