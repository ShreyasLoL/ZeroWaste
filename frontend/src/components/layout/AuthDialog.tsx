import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowLeft, ArrowRight, Check, HandHeart, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { BENGALURU_CENTER, LocationPicker } from '@/components/map/LocationPicker';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { CATEGORY_LABELS } from '@/lib/format';
import { playSoundCue } from '@/lib/soundEngine';
import type {
  DonationCategory,
  OrganizationRole,
  RegisterOrganizationInput,
  UserProfile,
} from '@/types/domain';

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMode?: 'signin' | 'signup';
  defaultRole?: OrganizationRole;
  onAuthenticated?: (profile: UserProfile) => void;
}

const DONOR_VENUE_TYPES = [
  'Restaurant',
  'Hostel dining',
  'Event caterer',
  'Bakery / cafe',
  'Institutional kitchen',
] as const;

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as DonationCategory[];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

function formatHourOption(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

export function AuthDialog({
  open,
  onOpenChange,
  defaultMode = 'signin',
  defaultRole = 'donor',
  onAuthenticated,
}: AuthDialogProps) {
  const { signIn, signUpWithOrganization, completePendingRegistration, authUser, profile } =
    usePlatformStore();

  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Role selection
  const [role, setRole] = useState<OrganizationRole>(defaultRole);

  // Step 2: Organization details
  const [orgName, setOrgName] = useState('');
  const [venueType, setVenueType] = useState<string>(DONOR_VENUE_TYPES[0]);
  const [addressLabel, setAddressLabel] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(BENGALURU_CENTER);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // NGO-specific fields
  const [dailyCapacity, setDailyCapacity] = useState('120');
  const [acceptedCategories, setAcceptedCategories] = useState<DonationCategory[]>([
    'cooked_meals',
    'bakery_pastry',
  ]);
  const [operatingStartHour, setOperatingStartHour] = useState(8);
  const [operatingEndHour, setOperatingEndHour] = useState(21);
  const [hasColdChain, setHasColdChain] = useState(true);

  // Step 3 / Sign-in: Account credentials
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const donorRadioRef = useRef<HTMLButtonElement | null>(null);
  const ngoRadioRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setRole(defaultRole);
      setStep(1);
      setError(null);
      setInfoNotice(null);
    }
  }, [open, defaultMode, defaultRole]);

  const toggleCategory = (cat: DonationCategory) => {
    setAcceptedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const validateStep2 = (): boolean => {
    setError(null);
    if (orgName.trim().length < 2) {
      setError('Enter your organization or venue name.');
      return false;
    }
    if (addressLabel.trim().length < 4) {
      setError('Enter a street address or pickup entrance.');
      return false;
    }
    if (contactName.trim().length < 2 || contactPhone.trim().length < 6) {
      setError('Enter a contact person and phone number.');
      return false;
    }
    if (role === 'ngo') {
      const cap = Number(dailyCapacity);
      if (!Number.isInteger(cap) || cap <= 0) {
        setError('Daily serving capacity must be a positive whole number.');
        return false;
      }
      if (operatingEndHour <= operatingStartHour) {
        setError('Closing hour must be later than opening hour.');
        return false;
      }
      if (acceptedCategories.length === 0) {
        setError('Select at least one food category you accept.');
        return false;
      }
    }
    return true;
  };

  const buildOrgPayload = (): RegisterOrganizationInput => ({
    role,
    name: orgName.trim(),
    institutionType: role === 'donor' ? venueType : 'NGO / Shelter',
    addressLabel: addressLabel.trim(),
    neighborhood: neighborhood.trim() || 'Bengaluru',
    lat: coords.lat,
    lng: coords.lng,
    contactName: contactName.trim(),
    contactPhone: contactPhone.trim(),
    displayName: displayName.trim() || contactName.trim(),
    ...(role === 'ngo'
      ? {
          dailyCapacityServings: Number(dailyCapacity),
          acceptedCategories,
          dietaryCapabilities: ['vegetarian'],
          operatingStartHour,
          operatingEndHour,
          hasColdChainTransport: hasColdChain,
        }
      : {}),
  });

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    setSubmitting(true);
    try {
      const signedInProfile = await signIn(email.trim(), password);
      if (signedInProfile) {
        playSoundCue('success');
        toast.success(`Welcome back, ${signedInProfile.displayName}.`);
        onOpenChange(false);
        onAuthenticated?.(signedInProfile);
      } else {
        playSoundCue('step');
        // Email verified cleanly, but organization setup wasn't stashed locally
        setMode('signup');
        setStep(1);
        setInfoNotice('Email confirmed! Finish setting up your organization details to open your portal.');
      }
    } catch (err) {
      playSoundCue('alert');
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your email and password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);

    if (displayName.trim().length < 2) {
      playSoundCue('alert');
      setError('Enter your name.');
      return;
    }

    const orgInput = buildOrgPayload();
    setSubmitting(true);
    try {
      // If user already signed in after confirming email but lacked an org profile, complete registration directly
      if (authUser && !profile) {
        const createdProfile = await completePendingRegistration(orgInput);
        playSoundCue('success');
        toast.success(`Welcome to ZeroWaste, ${createdProfile.displayName}.`);
        onOpenChange(false);
        onAuthenticated?.(createdProfile);
        return;
      }

      if (!email.trim() || password.length < 6) {
        playSoundCue('alert');
        setError('Enter a valid email and a password with at least 6 characters.');
        setSubmitting(false);
        return;
      }

      const res = await signUpWithOrganization({
        email: email.trim(),
        password,
        org: orgInput,
      });

      if (res.needsEmailConfirmation) {
        playSoundCue('step');
        toast.info('Check your email to confirm your account, then sign in.');
        setInfoNotice('Account created. Check your inbox to confirm your email, then sign in below.');
        setMode('signin');
        setStep(1);
      } else if (res.profile) {
        playSoundCue('success');
        toast.success(`Welcome to ZeroWaste, ${res.profile.displayName}.`);
        onOpenChange(false);
        onAuthenticated?.(res.profile);
      }
    } catch (err) {
      playSoundCue('alert');
      setError(err instanceof Error ? err.message : 'Could not finish creating your account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRadioKeyDown = (e: React.KeyboardEvent, current: OrganizationRole) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next: OrganizationRole = current === 'donor' ? 'ngo' : 'donor';
      setRole(next);
      if (next === 'donor') donorRadioRef.current?.focus();
      else ngoRadioRef.current?.focus();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setError(null);
          setInfoNotice(null);
        }
      }}
      title={mode === 'signin' ? 'Sign in to ZeroWaste' : 'Join ZeroWaste'}
      description={
        mode === 'signin'
          ? 'Sign in with your account email and password.'
          : 'Set up your kitchen or food distribution profile in three quick steps.'
      }
      maxWidthClassName={mode === 'signup' && step === 2 ? 'max-w-2xl' : 'max-w-lg'}
    >
      {/* Mode switcher */}
      <div className="mb-4 flex rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)] p-1 text-[13px]">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
            setInfoNotice(null);
          }}
          className={clsx(
            'flex-1 rounded-[6px] py-1.5 font-medium cursor-pointer transition-[background-color,color] duration-150',
            mode === 'signin'
              ? 'bg-[var(--zw-surface)] text-[var(--zw-ink)] shadow-xs'
              : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
          )}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setStep(1);
            setError(null);
            setInfoNotice(null);
          }}
          className={clsx(
            'flex-1 rounded-[6px] py-1.5 font-medium cursor-pointer transition-[background-color,color] duration-150',
            mode === 'signup'
              ? 'bg-[var(--zw-surface)] text-[var(--zw-ink)] shadow-xs'
              : 'text-[var(--zw-ink-muted)] hover:text-[var(--zw-ink)]',
          )}
        >
          Create account
        </button>
      </div>

      {infoNotice && (
        <div
          role="status"
          className="mb-4 rounded-[var(--zw-radius-control)] border border-[var(--zw-info-border)] bg-[var(--zw-info-bg)] px-3 py-2 text-[13px] text-[var(--zw-info-fg)]"
        >
          {infoNotice}
        </div>
      )}

      {mode === 'signin' ? (
        <form onSubmit={handleSignInSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="auth-signin-email" className="block text-[13px] font-semibold">
              Email
            </label>
            <input
              id="auth-signin-email"
              type="email"
              required
              autoComplete="email"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@organization.org"
              className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>

          <div>
            <label htmlFor="auth-signin-password" className="block text-[13px] font-semibold">
              Password
            </label>
            <input
              id="auth-signin-password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--zw-border)]">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Sign in
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          {/* 3-step indicator matching CreateDonationDialog */}
          <ol className="grid grid-cols-3 gap-2" aria-label="Account setup steps">
            {[
              { num: 1, label: 'Who are you?' },
              { num: 2, label: 'Organization details' },
              { num: 3, label: 'Account' },
            ].map((item) => {
              const active = step === item.num;
              const completed = step > item.num;
              return (
                <li
                  key={item.num}
                  className={clsx(
                    'flex items-center gap-2 rounded-[var(--zw-radius-control)] border px-3 py-2 text-[13px]',
                    active && 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/55 text-[var(--zw-oxblood)] font-medium',
                    completed && 'border-[var(--zw-success-border)] bg-[var(--zw-success-bg)]/50 text-[var(--zw-success-fg)]',
                    !active && !completed && 'border-[var(--zw-border)] bg-[var(--zw-canvas)] text-[var(--zw-ink-muted)]',
                  )}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] tabular-nums">
                    {completed ? <Check className="h-3 w-3" aria-hidden="true" /> : item.num}
                  </span>
                  <span className="truncate">{item.label}</span>
                </li>
              );
            })}
          </ol>

          {/* Step 1 — Role radio group */}
          {step === 1 && (
            <div className="space-y-4">
              <div
                role="radiogroup"
                aria-label="Choose how your organization uses ZeroWaste"
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <button
                  ref={donorRadioRef}
                  type="button"
                  role="radio"
                  aria-checked={role === 'donor'}
                  tabIndex={role === 'donor' ? 0 : -1}
                  onClick={() => setRole('donor')}
                  onKeyDown={(e) => handleRadioKeyDown(e, 'donor')}
                  className={clsx(
                    'flex flex-col items-start gap-2.5 rounded-[var(--zw-radius-card)] border p-4 text-left cursor-pointer',
                    'transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98]',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
                    role === 'donor'
                      ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/45 ring-1 ring-[var(--zw-oxblood)]/25'
                      : 'border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 hover:bg-[var(--zw-surface)]',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] bg-[var(--zw-oxblood)] text-[var(--zw-surface)]">
                      <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={clsx(
                        'h-4 w-4 rounded-full border-2 flex items-center justify-center',
                        role === 'donor' ? 'border-[var(--zw-oxblood)]' : 'border-[var(--zw-border-strong)]',
                      )}
                      aria-hidden="true"
                    >
                      {role === 'donor' && <span className="h-2 w-2 rounded-full bg-[var(--zw-oxblood)]" />}
                    </span>
                  </div>
                  <div>
                    <div className="font-serif text-[19px] font-semibold text-[var(--zw-ink)]">
                      I have surplus food
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--zw-ink-muted)]">
                      Restaurant, hostel dining hall, caterer, bakery, or event kitchen sharing extra meals.
                    </p>
                  </div>
                </button>

                <button
                  ref={ngoRadioRef}
                  type="button"
                  role="radio"
                  aria-checked={role === 'ngo'}
                  tabIndex={role === 'ngo' ? 0 : -1}
                  onClick={() => setRole('ngo')}
                  onKeyDown={(e) => handleRadioKeyDown(e, 'ngo')}
                  className={clsx(
                    'flex flex-col items-start gap-2.5 rounded-[var(--zw-radius-card)] border p-4 text-left cursor-pointer',
                    'transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.98]',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zw-oxblood)]',
                    role === 'ngo'
                      ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/45 ring-1 ring-[var(--zw-oxblood)]/25'
                      : 'border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 hover:bg-[var(--zw-surface)]',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--zw-radius-control)] bg-[var(--zw-oxblood)] text-[var(--zw-surface)]">
                      <HandHeart className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={clsx(
                        'h-4 w-4 rounded-full border-2 flex items-center justify-center',
                        role === 'ngo' ? 'border-[var(--zw-oxblood)]' : 'border-[var(--zw-border-strong)]',
                      )}
                      aria-hidden="true"
                    >
                      {role === 'ngo' && <span className="h-2 w-2 rounded-full bg-[var(--zw-oxblood)]" />}
                    </span>
                  </div>
                  <div>
                    <div className="font-serif text-[19px] font-semibold text-[var(--zw-ink)]">
                      I distribute food
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--zw-ink-muted)]">
                      NGO, shelter, or community kitchen claiming nearby surplus food and arranging pickups.
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--zw-border)]">
                <Button variant="secondary" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    playSoundCue('step');
                    setStep(2);
                  }}
                >
                  Next: Organization details
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 2 — Organization details tailored by role + LocationPicker */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="org-name" className="block text-[13px] font-semibold">
                    {role === 'donor' ? 'Kitchen or business name' : 'Organization name'}
                  </label>
                  <input
                    id="org-name"
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder={role === 'donor' ? 'e.g. Indiranagar Bistro' : 'e.g. Hope Community Kitchen'}
                    className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                  />
                </div>

                {role === 'donor' ? (
                  <div>
                    <label htmlFor="org-type" className="block text-[13px] font-semibold">
                      Kitchen type
                    </label>
                    <select
                      id="org-type"
                      value={venueType}
                      onChange={(e) => setVenueType(e.target.value)}
                      className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                    >
                      {DONOR_VENUE_TYPES.map((vt) => (
                        <option key={vt} value={vt}>
                          {vt}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="org-capacity" className="block text-[13px] font-semibold">
                      Daily capacity (servings)
                    </label>
                    <input
                      id="org-capacity"
                      type="number"
                      min={1}
                      step={1}
                      value={dailyCapacity}
                      onChange={(e) => setDailyCapacity(e.target.value)}
                      className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px] tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="org-address" className="block text-[13px] font-semibold">
                    Street address
                  </label>
                  <input
                    id="org-address"
                    type="text"
                    required
                    value={addressLabel}
                    onChange={(e) => setAddressLabel(e.target.value)}
                    placeholder="Street, building, or gate details"
                    className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                  />
                </div>
                <div>
                  <label htmlFor="org-neighborhood" className="block text-[13px] font-semibold">
                    Neighborhood / area
                  </label>
                  <input
                    id="org-neighborhood"
                    type="text"
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="e.g. Indiranagar, Bengaluru"
                    className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                  />
                </div>
              </div>

              <LocationPicker
                lat={coords.lat}
                lng={coords.lng}
                onChange={setCoords}
                label={
                  role === 'donor'
                    ? 'Pin your kitchen pickup spot on the map'
                    : 'Pin your center or receiving kitchen on the map'
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="org-contact-name" className="block text-[13px] font-semibold">
                    Contact person
                  </label>
                  <input
                    id="org-contact-name"
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                  />
                </div>
                <div>
                  <label htmlFor="org-contact-phone" className="block text-[13px] font-semibold">
                    Phone number
                  </label>
                  <input
                    id="org-contact-phone"
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                  />
                </div>
              </div>

              {role === 'ngo' && (
                <div className="space-y-3.5 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3.5">
                  <div>
                    <span className="block text-[13px] font-semibold text-[var(--zw-ink)]">
                      Accepted food categories
                    </span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ALL_CATEGORIES.map((cat) => {
                        const checked = acceptedCategories.includes(cat);
                        return (
                          <label
                            key={cat}
                            className={clsx(
                              'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12.5px] cursor-pointer',
                              checked
                                ? 'border-[var(--zw-oxblood)] bg-[var(--zw-rose-wash)]/70 text-[var(--zw-oxblood)] font-medium'
                                : 'border-[var(--zw-border)] bg-[var(--zw-surface)] text-[var(--zw-ink-muted)]',
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCategory(cat)}
                              className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                            />
                            {CATEGORY_LABELS[cat]}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label htmlFor="ngo-open-hr" className="block text-[12.5px] font-semibold">
                        Opens at
                      </label>
                      <select
                        id="ngo-open-hr"
                        value={operatingStartHour}
                        onChange={(e) => setOperatingStartHour(Number(e.target.value))}
                        className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-1.5 text-[13px] tabular-nums"
                      >
                        {HOURS.slice(0, 23).map((h) => (
                          <option key={h} value={h}>
                            {formatHourOption(h)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ngo-close-hr" className="block text-[12.5px] font-semibold">
                        Closes at
                      </label>
                      <select
                        id="ngo-close-hr"
                        value={operatingEndHour}
                        onChange={(e) => setOperatingEndHour(Number(e.target.value))}
                        className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-2.5 py-1.5 text-[13px] tabular-nums"
                      >
                        {HOURS.slice(1).map((h) => (
                          <option key={h} value={h}>
                            {formatHourOption(h)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="inline-flex min-h-[36px] items-center gap-2 rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-surface)] px-3 py-1.5 text-[13px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasColdChain}
                        onChange={(e) => setHasColdChain(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[var(--zw-oxblood)]"
                      />
                      Cold storage / chilled transport
                    </label>
                  </div>
                </div>
              )}

              {error && (
                <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
                  {error}
                </p>
              )}

              <div className="flex justify-between gap-2 pt-3 border-t border-[var(--zw-border)]">
                <Button variant="secondary" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    if (validateStep2()) {
                      if (!displayName.trim() && contactName.trim()) {
                        setDisplayName(contactName.trim());
                      }
                      playSoundCue('step');
                      setStep(3);
                    } else {
                      playSoundCue('alert');
                    }
                  }}
                >
                  Next: Account
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 3 — Account credentials */}
          {step === 3 && (
            <form onSubmit={handleSignUpSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-signup-name" className="block text-[13px] font-semibold">
                  Your name
                </label>
                <input
                  id="auth-signup-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                />
              </div>

              {!authUser && (
                <>
                  <div>
                    <label htmlFor="auth-signup-email" className="block text-[13px] font-semibold">
                      Email
                    </label>
                    <input
                      id="auth-signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@organization.org"
                      className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-signup-password" className="block text-[13px] font-semibold">
                      Password
                    </label>
                    <input
                      id="auth-signup-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="mt-1 w-full rounded-[var(--zw-radius-control)] border border-[var(--zw-border-strong)] bg-[var(--zw-surface)] px-3 py-2 text-[14px]"
                    />
                  </div>
                </>
              )}

              <div className="rounded-[var(--zw-radius-control)] border border-[var(--zw-border)] bg-[var(--zw-canvas)]/70 p-3 text-[12.5px] text-[var(--zw-ink-muted)]">
                Signing up <strong className="text-[var(--zw-ink)]">{orgName || 'your organization'}</strong> as a{' '}
                <strong className="text-[var(--zw-ink)]">
                  {role === 'donor' ? 'food donor' : 'food distribution partner'}
                </strong>{' '}
                in {neighborhood.trim() || 'Bengaluru'}.
              </div>

              {error && (
                <p role="alert" className="text-[12.5px] font-medium text-[var(--zw-error-fg)]">
                  {error}
                </p>
              )}

              <div className="flex justify-between gap-2 pt-3 border-t border-[var(--zw-border)]">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  {authUser && !profile ? 'Finish setup' : 'Create account'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Dialog>
  );
}
