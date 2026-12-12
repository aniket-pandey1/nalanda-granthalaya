-- Allow deleting Supabase Auth users cleanly when they have no circulation/fine obligations.
-- Borrower foreign keys on loans, reservations, and fines stay ON DELETE RESTRICT to protect active/ledger integrity.

ALTER TABLE public.members
  DROP CONSTRAINT IF EXISTS members_id_fkey,
  ADD CONSTRAINT members_id_fkey
    FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.loans
  DROP CONSTRAINT IF EXISTS loans_issued_by_fkey,
  ADD CONSTRAINT loans_issued_by_fkey
    FOREIGN KEY (issued_by) REFERENCES public.members(id) ON DELETE SET NULL;

ALTER TABLE public.fines
  DROP CONSTRAINT IF EXISTS fines_settled_by_fkey,
  ADD CONSTRAINT fines_settled_by_fkey
    FOREIGN KEY (settled_by) REFERENCES public.members(id) ON DELETE SET NULL;

ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_actor_id_fkey,
  ADD CONSTRAINT audit_logs_actor_id_fkey
    FOREIGN KEY (actor_id) REFERENCES public.members(id) ON DELETE SET NULL;
