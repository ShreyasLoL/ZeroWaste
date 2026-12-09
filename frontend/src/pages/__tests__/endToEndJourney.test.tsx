import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react';

vi.mock('@number-flow/react', () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { usePlatformStore } from '@/hooks/usePlatformStore';
import { useThemeStore } from '@/hooks/useThemeStore';
import { RequireRole, RoleRedirect } from '@/components/layout/RouteGuard';
import { LandingPage } from '@/pages/LandingPage';
import { DonorDashboardPage } from '@/pages/DonorDashboardPage';
import { NgoDashboardPage } from '@/pages/NgoDashboardPage';
import { IntelligencePage } from '@/pages/IntelligencePage';
import { NetworkLabPage } from '@/pages/NetworkLabPage';

// Mock ResizeObserver & IntersectionObserver & matchMedia for jsdom
class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  const storageMap = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, value);
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
  };
  vi.stubGlobal('localStorage', memoryStorage);
  Object.defineProperty(window, 'localStorage', {
    value: memoryStorage,
    configurable: true,
  });
  vi.stubGlobal('ResizeObserver', MockObserver);
  vi.stubGlobal('IntersectionObserver', MockObserver);
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
  usePlatformStore.getState().resetDemoState();
  useThemeStore.getState().setTheme('light');
  useThemeStore.setState({ soundEnabled: true });
});

afterEach(() => {
  cleanup();
});

function renderAt(initialRoute: string) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <Toaster />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/app" element={<RoleRedirect />} />
        <Route
          path="/donor"
          element={
            <RequireRole role="donor">
              <DonorDashboardPage />
            </RequireRole>
          }
        />
        <Route
          path="/ngo"
          element={
            <RequireRole role="ngo">
              <NgoDashboardPage />
            </RequireRole>
          }
        />
        <Route path="/intelligence" element={<IntelligencePage />} />
        <Route path="/network-lab" element={<NetworkLabPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ZeroWaste rendered UI integration', () => {
  it('renders the landing page with hero headline, primary actions, demo role buttons, and interactive sections', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: /surplus has somewhere to go\./i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /donate food/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /find available donations/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /try as restaurant/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /try as ngo/i }).length).toBeGreaterThan(0);
    const replayButton = screen.getByRole('button', { name: /replay 3d to 2d dispatch story/i });
    expect(replayButton).toBeInTheDocument();
    fireEvent.click(replayButton);
    expect(screen.getByText(/demonstration session ledger/i)).toBeInTheDocument();
    expect(screen.getByText('Naila')).toBeInTheDocument();
    expect(screen.getByText('R25EI031')).toBeInTheDocument();
    expect(screen.getByText('Yumna')).toBeInTheDocument();
    expect(screen.getByText('R25EI058')).toBeInTheDocument();
    expect(screen.getByText('Shreyas')).toBeInTheDocument();
    expect(screen.getByText('R25EI041')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /zerowaste github repository/i }),
    ).toHaveAttribute('href', 'https://github.com/ShreyasLoL/ZeroWaste');
  });

  it('toggles theme mode and sound preference with localStorage persistence', () => {
    renderAt('/');

    const toDarkBtn = screen.getAllByRole('button', { name: /switch to dark mode/i })[0]!;
    fireEvent.click(toDarkBtn);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('zerowaste-theme-v1')).toBe('dark');

    const toLightBtn = screen.getAllByRole('button', { name: /switch to light mode/i })[0]!;
    fireEvent.click(toLightBtn);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('zerowaste-theme-v1')).toBe('light');

    const muteBtn = screen.getAllByRole('button', { name: /mute interface sounds/i })[0]!;
    fireEvent.click(muteBtn);
    expect(window.localStorage.getItem('zerowaste-sound-v1')).toBe('0');

    const unmuteBtn = screen.getAllByRole('button', { name: /enable interface sounds/i })[0]!;
    expect(unmuteBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(unmuteBtn);
    expect(window.localStorage.getItem('zerowaste-sound-v1')).toBe('1');
  });

  it('redirects unauthenticated visitors on /donor to landing with auth dialog open', async () => {
    renderAt('/donor');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /sign in to zerowaste/i })).toBeInTheDocument();
  });

  it('enforces role-scoped route guards and hides org switcher when signed in', async () => {
    // Demo donor hitting /ngo redirects to /donor
    usePlatformStore.getState().enterDemoRole('donor');
    const donorRedirectView = renderAt('/ngo');
    expect(await screen.findByRole('button', { name: /post surplus food/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Impact' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Find food' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /active donor organization/i })).toBeInTheDocument();
    donorRedirectView.unmount();

    // Demo NGO hitting /donor redirects to /ngo
    usePlatformStore.getState().enterDemoRole('ngo');
    const ngoRedirectView = renderAt('/donor');
    expect(await screen.findByRole('link', { name: 'Find food' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My pickups' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'History' })).toBeInTheDocument();
    ngoRedirectView.unmount();

    // Signed-in non-demo account hides the org switcher dropdown
    usePlatformStore.setState({
      profile: {
        id: 'user-signed-in',
        email: 'kitchen@northgate.org',
        displayName: 'Priya Nair',
        role: 'donor',
        organizationId: 'donor-northgate',
        isDemo: false,
      },
      authLoading: false,
    });
    renderAt('/donor');
    expect(await screen.findByRole('button', { name: /post surplus food/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: /active donor organization/i }),
    ).not.toBeInTheDocument();
  });

  it('renders the Network Lab with reduced-motion static SVG fallback, Bangalore map, and optimizer benchmark panel', () => {
    renderAt('/network-lab');
    expect(screen.getByRole('heading', { name: /living redistribution network lab/i })).toBeInTheDocument();
    expect(screen.getByText(/seed #4209/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /bengaluru geospatial network map/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /replay animation/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /scale benchmark: 100 to 100k donations/i })).toBeInTheDocument();
    expect(screen.getAllByText(/greedy \(first-come\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/gale-shapley stable/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/min-cost max-flow/i).length).toBeGreaterThan(0);
  });

  it('executes donor creation, screening disclosure, NGO compatibility & over-allocation guard, and lifecycle progression', async () => {
    // 1. Donor creates a donation in demo mode
    usePlatformStore.getState().enterDemoRole('donor');
    const donorView = renderAt('/donor');
    fireEvent.click(screen.getByRole('button', { name: /post surplus food/i }));

    const titleInput = await screen.findByLabelText(/food description/i);
    fireEvent.change(titleInput, { target: { value: 'Roasted millet & vegetable stew' } });
    fireEvent.change(screen.getByLabelText(/estimated servings/i), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /next: storage/i }));

    fireEvent.click(await screen.findByRole('button', { name: /next: pickup & screening preview/i }));

    const createDialog = await screen.findByRole('dialog');
    expect(within(createDialog).getByText(/software screening does not guarantee food safety/i)).toBeInTheDocument();
    fireEvent.click(within(createDialog).getByRole('button', { name: /publish donation listing/i }));

    expect(
      await screen.findByRole('heading', { level: 2, name: /roasted millet & vegetable stew/i }),
    ).toBeInTheDocument();
    donorView.unmount();

    // 2. NGO inspects compatibility, fails over-allocation, then reserves 40 servings
    usePlatformStore.getState().enterDemoRole('ngo');
    const ngoView = renderAt('/ngo');
    const listingButton = await screen.findByRole('button', { name: /roasted millet & vegetable stew/i });
    fireEvent.click(listingButton);

    expect(await screen.findByText(/explainable compatibility breakdown/i)).toBeInTheDocument();
    expect(screen.getByText(/distance & transit/i)).toBeInTheDocument();

    const reserveInput = screen.getByLabelText(/servings to reserve/i);
    fireEvent.change(reserveInput, { target: { value: '999' } });
    fireEvent.click(screen.getByRole('button', { name: /accept & reserve servings/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/only 60 unallocated servings remain/i);

    fireEvent.change(reserveInput, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: /accept & reserve servings/i }));

    // Switch to My allocations & pickups
    fireEvent.click(screen.getByRole('tab', { name: /my allocations & pickups/i }));
    const scheduleButtons = await screen.findAllByRole('button', { name: /schedule pickup/i });
    fireEvent.click(scheduleButtons[0]!);

    const confirmSchedule = await screen.findByRole('button', { name: /confirm pickup schedule/i });
    fireEvent.click(confirmSchedule);

    // Confirm collected via 3-step checklist
    const collectButtons = await screen.findAllByRole('button', { name: /confirm collected/i });
    fireEvent.click(collectButtons[0]!);

    const dialog = await screen.findByRole('dialog');
    const checkboxes = within(dialog).getAllByRole('checkbox');
    for (const cb of checkboxes) {
      fireEvent.click(cb);
    }
    fireEvent.click(within(dialog).getByRole('button', { name: /confirm collected/i }));

    // Record distribution
    const distributeButtons = await screen.findAllByRole('button', { name: /record distribution/i });
    fireEvent.click(distributeButtons[0]!);
    fireEvent.click(await screen.findByRole('button', { name: /save distribution record/i }));

    // Mark completed
    const completeButton = await screen.findByRole('button', { name: /mark completed/i });
    fireEvent.click(completeButton);

    const deliveredBadges = await screen.findAllByText('Delivered');
    expect(deliveredBadges.length).toBeGreaterThan(0);
    ngoView.unmount();

    // 3. Intelligence page reflects live session data and supports keyboard selection
    const intelView = renderAt('/intelligence');
    expect(screen.getByRole('heading', { name: /intelligence & allocation network/i })).toBeInTheDocument();
    expect(screen.getByText(/POST \/v1\/matching\/recommend/i)).toBeInTheDocument();
    const donorNodeBtn = screen.getByRole('button', { name: /donor node deccan culinary commissary/i });
    fireEvent.keyDown(donorNodeBtn, { key: 'Enter' });
    expect(screen.getByText(/active session donations/i)).toBeInTheDocument();
    intelView.unmount();
  });
});
