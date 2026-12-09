-- Remove self-referential subselect from profiles_update_own WITH CHECK (fixes 42P17).
-- Column immutability for role, organization_id, and email remains enforced by
-- trg_guard_profile_immutable_columns (BEFORE UPDATE trigger raising 42501).
alter policy "profiles_update_own" on public.profiles
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
