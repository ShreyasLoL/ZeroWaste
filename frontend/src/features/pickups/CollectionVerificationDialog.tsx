import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { playSoundCue } from '@/lib/soundEngine';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import type { CollectionVerificationChecklist } from '@/types/domain';

interface CollectionVerificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  donationTitle: string;
  servings: number;
  defaultVerifierName: string;
  onConfirm: (checklist: CollectionVerificationChecklist) => Promise<void>;
}

export function CollectionVerificationDialog({
  open,
  onOpenChange,
  donationTitle,
  servings,
  defaultVerifierName,
  onConfirm,
}: CollectionVerificationDialogProps) {
  const [temperatureChecked, setTemperatureChecked] = useState(false);
  const [packagingIntact, setPackagingIntact] = useState(false);
  const [allergensConfirmed, setAllergensConfirmed] = useState(false);
  const [verifierName, setVerifierName] = useState(defaultVerifierName);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setVerifierName(defaultVerifierName);
      setTemperatureChecked(false);
      setPackagingIntact(false);
      setAllergensConfirmed(false);
    }
  }, [open, defaultVerifierName]);

  const allChecked =
    temperatureChecked && packagingIntact && allergensConfirmed && verifierName.trim().length >= 2;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allChecked) return;
    setSubmitting(true);
    try {
      await onConfirm({
        temperatureChecked,
        packagingIntact,
        allergensConfirmed,
        verifierName: verifierName.trim(),
      });
      playSoundCue('success');
      onOpenChange(false);
      setTemperatureChecked(false);
      setPackagingIntact(false);
      setAllergensConfirmed(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not confirm collection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Confirm physical collection handoff"
      description={`${donationTitle} (${servings} servings)`}
      maxWidthClassName="max-w-lg"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <p className="text-[13px] text-[var(--zw-ink-muted)]">
          Software preliminary screening does not verify food safety. Confirm the physical dock inspection steps before marking this allocation as collected:
        </p>

        <div className="space-y-2.5">
          <label className="flex items-start gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={temperatureChecked}
              onChange={(e) => {
                if (e.target.checked) playSoundCue('step');
                setTemperatureChecked(e.target.checked);
              }}
              className="mt-0.5 h-4 w-4 accent-[var(--zw-oxblood)]"
            />
            <span>Core / surface holding temperature checked and acceptable for transport</span>
          </label>

          <label className="flex items-start gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={packagingIntact}
              onChange={(e) => {
                if (e.target.checked) playSoundCue('step');
                setPackagingIntact(e.target.checked);
              }}
              className="mt-0.5 h-4 w-4 accent-[var(--zw-oxblood)]"
            />
            <span>Containers sealed, uncontaminated, and loaded into insulated transport</span>
          </label>

          <label className="flex items-start gap-3 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[13.5px] cursor-pointer">
            <input
              type="checkbox"
              checked={allergensConfirmed}
              onChange={(e) => {
                if (e.target.checked) playSoundCue('step');
                setAllergensConfirmed(e.target.checked);
              }}
              className="mt-0.5 h-4 w-4 accent-[var(--zw-oxblood)]"
            />
            <span>Allergen disclosure and reheating/handling instructions confirmed with kitchen staff</span>
          </label>
        </div>

        <div>
          <label htmlFor="verifier-name" className="block text-[13px] font-semibold text-[var(--zw-ink)]">
            Verifying courier / staff member name
          </label>
          <input
            id="verifier-name"
            type="text"
            value={verifierName}
            onChange={(e) => setVerifierName(e.target.value)}
            placeholder="Full name…"
            className="mt-1.5 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--zw-border)]">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!allChecked} loading={submitting}>
            Confirm collected
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
