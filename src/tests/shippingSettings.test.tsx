import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_SHOWCASE_CARDS,
  SEED_STARTER_BUNDLES,
} from '../data/seedCatalog';

const pushToastMock = vi.fn();
const refetchCatalogMock = vi.fn().mockResolvedValue(undefined);
const adminSaveStoreSettingsMock = vi.fn().mockResolvedValue(undefined);

vi.mock('../context/StoreContext', () => ({
  useStore: () => ({
    user: {
      uid: 'super_admin_1',
      email: 'naeemkk10000@gmail.com',
      displayName: 'PetDrop Owner',
      emailVerified: true,
    },
    authReady: true,
    staffRole: 'SUPER_ADMIN',
    signInWithGoogle: vi.fn(),
    products: SEED_PRODUCTS,
    categories: SEED_CATEGORIES,
    brands: SEED_BRANDS,
    starterBundles: SEED_STARTER_BUNDLES,
    showcaseCards: SEED_SHOWCASE_CARDS,
    banners: SEED_BANNERS,
    settings: DEFAULT_STORE_SETTINGS,
    isFirestoreSeeded: true,
    refetchCatalog: refetchCatalogMock,
    formatPrice: (n: number) => `AED ${n.toFixed(2)}`,
    pushToast: pushToastMock,
  }),
}));

vi.mock('../services/firestoreService', () => ({
  adminFetchAllOperationalData: vi.fn().mockResolvedValue({
    orders: [],
    prescriptions: [],
    customers: [],
    reviews: [],
    coupons: [],
    inventory: [],
    movements: [],
    staff: [],
  }),
  adminSaveStoreSettings: (...args: unknown[]) => adminSaveStoreSettingsMock(...args),
  adminUpsertProduct: vi.fn(),
  adminDeleteProduct: vi.fn(),
  adminUpsertBrand: vi.fn(),
  adminDeleteBrand: vi.fn(),
  adminUpsertCoupon: vi.fn(),
  adminModerateReview: vi.fn(),
  adminReviewPrescription: vi.fn(),
  adminUpsertStaffMember: vi.fn(),
  seedCatalogToFirestore: vi.fn(),
}));

vi.mock('../services/apiClient', () => ({
  fetchPaymentGatewayConfig: vi.fn().mockResolvedValue({
    provider: 'network_international',
    sandbox_mode: false,
    ngenius_configured: true,
    has_api_key: true,
    has_outlet_ref: true,
    api_base: 'https://api-gateway.ngenius-payments.com',
    action: 'SALE',
  }),
  testNGeniusGatewayConnection: vi.fn(),
  syncAdminProductToServer: vi.fn(),
  deleteAdminProductOnServer: vi.fn(),
}));

import { AdminDashboardPage } from '../pages/AdminDashboardPage';

describe('Admin Shipping Charges Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminSaveStoreSettingsMock.mockResolvedValue(undefined);
    refetchCatalogMock.mockResolvedValue(undefined);
  });

  it('allows updating shipping charges including 0 and decimals and saves to Firestore', async () => {
    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Settings$/i }));

    const thresholdInput = screen.getByLabelText(/Free Shipping Threshold \(AED\)/i);
    const standardInput = screen.getByLabelText(/Standard Shipping Fee \(AED\)/i);
    const expressInput = screen.getByLabelText(/Express Shipping Fee \(AED\)/i);
    const sameDayInput = screen.getByLabelText(/Same-Day Dubai Shipping Fee \(AED\)/i);

    fireEvent.change(thresholdInput, { target: { value: '220' } });
    fireEvent.change(standardInput, { target: { value: '0' } });
    fireEvent.change(expressInput, { target: { value: '24.5' } });
    fireEvent.change(sameDayInput, { target: { value: '39' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Store Settings/i }));
    });

    await waitFor(() => expect(adminSaveStoreSettingsMock).toHaveBeenCalledTimes(1));
    expect(adminSaveStoreSettingsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        free_shipping_threshold: 220,
        standard_shipping_fee: 0,
        express_shipping_fee: 24.5,
        same_day_shipping_fee: 39,
      }),
    );
    expect(refetchCatalogMock).toHaveBeenCalledTimes(1);
    expect(pushToastMock).toHaveBeenCalledWith(
      'Store settings and shipping charges saved to Firestore.',
    );
  });

  it('surfaces an error toast when saving shipping settings fails', async () => {
    adminSaveStoreSettingsMock.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Settings$/i }));

    fireEvent.change(screen.getByLabelText(/Standard Shipping Fee \(AED\)/i), {
      target: { value: '15' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Store Settings/i }));
    });

    await waitFor(() =>
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.stringMatching(/Could not save store settings/i),
        'error',
      ),
    );
  });
});
