-- Covering indexes for remaining foreign keys flagged by Supabase performance advisor

create index if not exists idx_allocations_reserved_by on public.allocations (reserved_by);
create index if not exists idx_donations_created_by on public.donations (created_by);
create index if not exists idx_notifications_donation_id on public.notifications (donation_id);
create index if not exists idx_notifications_recipient_org_id on public.notifications (recipient_org_id);
create index if not exists idx_status_events_allocation_id on public.status_events (allocation_id);
