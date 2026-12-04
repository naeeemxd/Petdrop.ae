import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_STORE_SETTINGS, SEED_PRODUCTS } from '../data/seedCatalog';

const pushToastMock = vi.fn();

vi.mock('../context/StoreContext', () => ({
  useStore: () => ({
    user: {
      uid: 'user_checkout_1',
      email: 'customer@petdrop.ae',
      displayName: 'Sara Al Mansoori',
      emailVerified: true,
    },
    signInWithGoogle: vi.fn(),
    cart: [
      {
        product_id: SEED_PRODUCTS[0].id,
        sku: SEED_PRODUCTS[0].sku,
        name: SEED_PRODUCTS[0].name,
        image: SEED_PRODUCTS[0].images[0],
        unit_price: SEED_PRODUCTS[0].price,
        quantity: 1,
        prescription_required: false,
      },
    ],
    settings: DEFAULT_STORE_SETTINGS,
    clearCart: vi.fn(),
    formatPrice: (n: number) => `AED ${n.toFixed(2)}`,
    pushToast: pushToastMock,
  }),
}));

vi.mock('../services/firestoreService', () => ({
  listUserAddresses: vi.fn().mockResolvedValue([]),
  listUserPrescriptions: vi.fn().mockResolvedValue([]),
  createPrescriptionRecord: vi.fn(),
  placeTransactionalOrder: vi.fn(),
}));

const reverseGeocodeMock = vi.fn().mockResolvedValue({
  found: true,
  resolved_by: 'google_geocoding',
  country: 'United Arab Emirates',
  emirate: 'Dubai',
  city: 'Dubai',
  area: 'Jumeirah 1',
  street: 'Villa 14, Al Wasl Road',
  building: 'Villa 14',
  postal_code: '',
  formatted_address: 'Villa 14, Al Wasl Road, Jumeirah 1, Dubai, UAE',
  lat: 25.2241,
  lng: 55.2584,
});

vi.mock('../services/apiClient', () => ({
  validateCheckoutOnServer: vi.fn(),
  createPaymentIntentOnServer: vi.fn(),
  dispatchNotificationEmail: vi.fn(),
  uploadPrescriptionToPrivateStorage: vi.fn(),
  reverseGeocodeCoordinates: (...args: unknown[]) => reverseGeocodeMock(...args),
}));

import { CheckoutPage } from '../pages/CheckoutPage';

describe('CheckoutPage Step 1 Verification & Location Picker', () => {
  beforeEach(() => {
    pushToastMock.mockClear();
    reverseGeocodeMock.mockClear();
  });

  it('blocks advancing to Step 2 with a toast when phone or address is missing or random, and advances only once fully typed', async () => {
    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    const continueBtn = screen.getByRole('button', {
      name: /Continue to Delivery & Verification/i,
    });

    // 1. Blank phone + blank city + blank street -> stays on Step 1 & shows toast
    fireEvent.click(continueBtn);
    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(expect.any(String), 'error');
    });
    expect(screen.getByText(/Step 1 of 3/i)).toBeInTheDocument();

    // 2. Random/fake phone number -> stays on Step 1 & shows phone error toast
    pushToastMock.mockClear();
    fireEvent.change(screen.getByLabelText(/UAE \/ Mobile Phone/i), {
      target: { value: '+971 50 123 4567' },
    });
    fireEvent.change(screen.getByLabelText(/^City \*/i), {
      target: { value: 'Dubai' },
    });
    fireEvent.change(screen.getByLabelText(/Street \/ Villa \*/i), {
      target: { value: 'Villa 14, Al Wasl Road' },
    });

    fireEvent.click(continueBtn);
    await waitFor(() => {
      expect(pushToastMock).toHaveBeenCalledWith(
        expect.stringMatching(/random|placeholder|sequential/i),
        'error',
      );
    });
    expect(screen.getByText(/Step 1 of 3/i)).toBeInTheDocument();

    // 3. Valid real phone + full address -> advances to Step 2
    pushToastMock.mockClear();
    fireEvent.change(screen.getByLabelText(/UAE \/ Mobile Phone/i), {
      target: { value: '+971 50 482 1934' },
    });

    fireEvent.click(continueBtn);
    await waitFor(() => {
      expect(screen.getByText(/Step 2 of 3/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Delivery Method/i)).toBeInTheDocument();
  });

  it('populates address fields from Current GPS Location and opens interactive map toggle', async () => {
    const getCurrentPositionMock = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 25.2241,
          longitude: 55.2584,
          accuracy: 10,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      } as GeolocationPosition);
    });
    Object.defineProperty(globalThis.navigator, 'geolocation', {
      value: { getCurrentPosition: getCurrentPositionMock },
      configurable: true,
    });

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Use Current Location/i }));

    await waitFor(() => {
      expect(reverseGeocodeMock).toHaveBeenCalledWith(25.2241, 55.2584);
    });

    expect(screen.getByLabelText(/^City \*/i)).toHaveValue('Dubai');
    expect(screen.getByLabelText(/Area \/ Community/i)).toHaveValue('Jumeirah 1');
    expect(screen.getByLabelText(/Street \/ Villa \*/i)).toHaveValue('Villa 14, Al Wasl Road');
    expect(screen.getByText(/Pinned location:/i)).toBeInTheDocument();

    // Toggle interactive map view
    fireEvent.click(screen.getByRole('button', { name: /Select on Map/i }));
    expect(screen.getByRole('button', { name: /Hide Map/i })).toBeInTheDocument();
  });
});
