import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import type { OrganizationRole } from '@/types/domain';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultRole?: OrganizationRole;
}

export function AuthDialog({
  open,
  onOpenChange,
  defaultRole = 'donor',
}: AuthDialogProps) {
  const { organizations, signIn, signUp } = usePlatformStore();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<OrganizationRole>(defaultRole);
  const roleOrgs = useMemo(
    () => organizations.filter((o) => o.role === role),
    [organizations, role],
  );
  const [organizationId, setOrganizationId] = useState(() => roleOrgs[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRoleChange = (nextRole: OrganizationRole) => {
    setRole(nextRole);
    const firstOrg = organizations.find((o) => o.role === nextRole);
    if (firstOrg) setOrganizationId(firstOrg.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signIn(email.trim(), password);
        toast.success('Signed in to live Supabase workspace.');
        onOpenChange(false);
      } else {
        const selectedOrgId = organizationId || roleOrgs[0]?.id || '';
        const res = await signUp({
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          role,
          organizationId: selectedOrgId,
        });
        if (res.needsEmailConfirmation) {
          toast.info('Check your email to confirm your account, then sign in.');
          setMode('signin');
        } else {
          toast.success('Account created and linked to organization.');
          onOpenChange(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setError(null);
      }}
      title={mode === 'signin' ? 'Sign in to live database' : 'Create organization account'}
      description="Signed-in coordinators persist donations, allocations, and pickups directly to Supabase Postgres."
      maxWidthClassName="max-w-md"
    >
      <div className="mb-4 flex rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-1 text-[13px]">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
          }}
          className={`flex-1 rounded-[6px] py-1.5 font-medium cursor-pointer ${
            mode === 'signin'
              ? 'bg-[var(--zw-surface)] text-[var(--zw-ink)] shadow-xs'
              : 'text-[var(--zw-ink-muted)]'
          }`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError(null);
          }}
          className={`flex-1 rounded-[6px] py-1.5 font-medium cursor-pointer ${
            mode === 'signup'
              ? 'bg-[var(--zw-surface)] text-[var(--zw-ink)] shadow-xs'
              : 'text-[var(--zw-ink-muted)]'
          }`}
        >
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'signup' && (
          <>
            <div>
              <label htmlFor="auth-name" className="block text-[13px] font-semibold">
                Your name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rohan Deshmukh"
                className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="auth-role" className="block text-[13px] font-semibold">
                  Role
                </label>
                <select
                  id="auth-role"
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as OrganizationRole)}
                  className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13.5px]"
                >
                  <option value="donor">Donor kitchen</option>
                  <option value="ngo">Recipient NGO</option>
                </select>
              </div>
              <div>
                <label htmlFor="auth-org" className="block text-[13px] font-semibold">
                  Organization
                </label>
                <select
                  id="auth-org"
                  value={organizationId || roleOrgs[0]?.id || ''}
                  onChange={(e) => setOrganizationId(e.target.value)}
                  className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-2 text-[13.5px]"
                >
                  {roleOrgs.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-[13px] font-semibold">
            Email
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="coordinator@organization.org"
            className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-[13px] font-semibold">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
          />
        </div>

        {error && (
          <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--zw-border)]">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
