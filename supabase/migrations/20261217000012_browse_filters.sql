-- Meal Planner v4.5.6: migration 12/13
-- Fresh Supabase project; apply in timestamp order, once.

-- state.tags, state.search, state.starredOnly. One row per user/ZIP.
-- Use existing normalizeTags() on read/write to keep the same filter semantics.
create table public.browse_filters (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    zip_code text not null default '' check (zip_code = '' or zip_code ~ '^[0-9]{5}$'),
    tags text[] not null default '{}'::text[] check (array_position(tags, null) is null),
    search text not null default '',
    starred_only boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, zip_code)
);

alter table public.browse_filters enable row level security;
revoke all privileges on table public.browse_filters from public, anon, authenticated;
grant select, insert, update, delete on table public.browse_filters to authenticated, service_role;

create policy planner_owner on public.browse_filters
    as permissive for all to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy planner_registered_only on public.browse_filters
    as restrictive for all to authenticated
    using ((select auth.jwt() ->> 'is_anonymous') = 'false')
    with check ((select auth.jwt() ->> 'is_anonymous') = 'false');

create trigger planner_row_metadata
    before insert or update on public.browse_filters
    for each row execute function meal_planner_private.set_row_metadata();
