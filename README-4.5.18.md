# Meal Planner v4.5.18 — loading and collaboration

## Install (in order)

1. Back up your Supabase project and any pending browser changes. Do not clear website data.
2. In the existing Supabase project, apply `supabase/migrations/20261225000015_transactional_sync.sql` after migration 14. Use your existing migration workflow (or run the entire file in SQL Editor once if you manage migrations manually). It creates a private per-account history table and two RPC functions; it does not delete or replace existing recipe or planner tables. The migration is wrapped in a transaction.
3. Extract this ZIP over the existing v4.5.17 repository, preserving directories. Upload/commit the four changed frontend files together. Existing recipe data, IDs, ingestion data, custom recipe table and Supabase configuration are unchanged.
4. Reload the site on all devices. If the cloud menu says migration 15 is required, check the database migration and reload again. Old clients may continue using legacy synchronization, but do not get the new merge and history guarantees. Use the current version on every device sharing an account.

Read-only database check (SQL Editor):

```sql
select to_regclass('public.planner_sync_history') as history_table,
       to_regprocedure('public.planner_apply_operation(text,text,jsonb)') as write_rpc,
       to_regprocedure('public.planner_sync_snapshot()') as snapshot_rpc;
```

All three should be non-null. Verify that `planner_sync_history` has RLS enabled and that only the account owner can read its history; the client must never use a service-role key.

## Loading

The seasonal scene stays mounted while authentication, saved-session restoration, initial data retrieval and sign-out take place. No form, partially populated planner or previous account is visible underneath it. A small spinner appears after 350 ms. When ready, the next screen fades in; there is no artificial minimum loading duration. Reduced-motion preferences are respected. Normal account login with an empty journal uses one consolidated snapshot RPC rather than fetching all tables twice; Realtime subscription does not delay showing the home page. A failed request returns to the existing login/error flow.

## Collaboration

- The local durable journal is retained. Each operation has a deterministic ID, so a committed request whose response was lost is not replayed twice. Server transactions serialize operations per account and assign monotonically increasing revisions. A device clock is not used to decide the winning value.
- A three-way merge retains independent row edits and independent fields (including compatible JSON object edits). Conflicting scalar or array edits use the latest accepted server operation. Quantity and unit stay together where units have changed. The current quantity picker sets an absolute value; it is not a relative-increment control.
- New selected recipes append, and removals affect only the selected recipe. Reorders send anchored move intentions rather than rewriting stale whole-week positions. If the same meal is moved twice, the last accepted movement applies. A removed meal is not resurrected by a stale move. The existing cooking dependency order is still enforced in the UI.
- Changes to a shopping quantity and a shopping removal flag are separate records. A removed item stays removed; restoring it can reveal the new quantity.
- Each valid operation and its outcome, prior value and resulting value is recorded in `planner_sync_history`. Rejected/held/superseded operations remain available for recovery; both conflicting method texts remain in history. A deterministic invalid record is isolated; recognized dependent queued edits are held in recovery. Network/permission/schema failures remain pending, since discarding them could lose a valid request.
- Undo checks the displayed value and sends a strict server precondition. If another device has changed the affected record, that inverse edit is not applied. Multi-record UI actions are journaled as individual transactions; they can be partially accepted, with outcomes retained. It is not a full CRDT or a global undo stack. Conflicting edits cannot always both appear in the current state.

## Cloud menu

**Force sync:** refreshes the authenticated session, retries pending writes and retrieves the current account snapshot. It does not overwrite newer cloud data with a full local snapshot.

**Export recovery data:** downloads the current local journal, browser snapshot, live edits and available account cloud history. Treat the file as private household data. It can be inspected to recover changes manually; it is not an automatic restore/import file.

**Repair sync:** asks for confirmation, downloads a backup, stores a local recovery copy and quarantines the pending local journal before rebuilding the current account from Supabase. Use this only after trying Force sync. Repair is not the same as force-uploading local edits. No remote recipe data or authentication account is deleted. Edits made on another device are not discarded. Close editors before repairing and keep the downloaded recovery file. Avoid performing repair from two tabs at once.

A legacy pending reorder from an earlier version can be recorded in history rather than applying stale positional values; reapply that cooking order using the new UI if necessary. Browser-only drafts that were never queued cannot be recovered from the cloud. History is retained until explicitly managed; it may grow over time. Offline edits in an already open session remain queued; starting a fresh authenticated session still needs the server.

## Verification before household rollout

The included Node tests exercise client operations, all five-meal order permutations, independent additions, idempotent retry after a lost response, dependency isolation, and backup/repair, using a mock of the RPC contract. Run:

```sh
node --test tests/*.test.js tests/*.test.cjs
python3 -m unittest discover -s tests -p 'test*.py'
python3 tools/build_browser_bundle.py --check
```

**Not a live database test.** The migration has not been executed against a real PostgreSQL/Supabase project in the development environment. First apply it to a staging project/branch or backed-up database, verify the SQL completes, and test with a disposable account in two separate browser sessions. Confirm independent meal additions both appear, conflicting quantity edits preserve both intentions in history, a stale undo cannot overwrite a new value, a retry does not double-apply an operation, and cross-account RLS prevents history access. If any migration statement fails, do not deploy the frontend until resolved. Native iOS behavior also requires on-device verification.
