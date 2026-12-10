import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_STORE_SETTINGS, SEED_PRODUCTS } from '../data/seedCatalog';

const pushToastMock = vi.fn();
const clearCartMock = vi.fn();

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
    clearCart: clearCartMock,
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

const validateCheckoutMock = vi.fn();
const createPaymentIntentMock = vi.fn();
const dispatchNotificationMock = vi.fn().mockResolvedValue(null);
const fetchGatewayConfigMock = vi.fn().mockResolvedValue({
  provider: 'network_international',
  sandbox_mode: true,
  ngenius_configured: false,
  has_api_key: false,
  has_outlet_ref: false,
  api_base: 'https://api-gateway.sandbox.ngenius-payments.com',
  action: 'SALE',
});
const verifyPaymentMock = vi.fn();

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
  validateCheckoutOnServer: (...args: unknown[]) => validateCheckoutMock(...args),
  createPaymentIntentOnServer: (...args: unknown[]) => createPaymentIntentMock(...args),
  dispatchNotificationEmail: (...args: unknown[]) => dispatchNotificationMock(...args),
  uploadPrescriptionToPrivateStorage: vi.fn(),
  fetchPaymentGatewayConfig: (...args: unknown[]) => fetchGatewayConfigMock(...args),
  verifyPaymentOnServer: (...args: unknown[]) => verifyPaymentMock(...args),
  reverseGeocodeCoordinates: (...args: unknown[]) => reverseGeocodeMock(...args),
}));

import { placeTransactionalOrder } from '../services/firestoreService';
import { CheckoutPage } from '../pages/CheckoutPage';

const sampleQuote = {
  valid: true,
  requires_prescription: false,
  items: [
    {
      product_id: SEED_PRODUCTS[0].id,
      sku: SEED_PRODUCTS[0].sku,
      name: SEED_PRODUCTS[0].name,
      image: SEED_PRODUCTS[0].images[0],
      unit_price: SEED_PRODUCTS[0].price,
      quantity: 1,
      line_total: SEED_PRODUCTS[0].price,
      prescription_required: false,
    },
  ],
  subtotal: 185,
  discount: 0,
  shipping_fee: 0,
  vat_rate_percent: 5,
  tax: 9.25,
  total: 194.25,
  currency: 'AED',
  server_signature: 'sig_test_ngenius_1',
};

async function advanceCheckoutToStep3() {
  fireEvent.change(screen.getByLabelText(/UAE \/ Mobile Phone/i), {
    target: { value: '+971 50 482 1934' },
  });
  fireEvent.change(screen.getByLabelText(/^City \*/i), { target: { value: 'Dubai' } });
  fireEvent.change(screen.getByLabelText(/Street \/ Villa \*/i), {
    target: { value: 'Villa 14, Al Wasl Road' },
  });

  fireEvent.click(screen.getByRole('button', { name: /Continue to Delivery & Verification/i }));
  await waitFor(() => {
    expect(screen.getByText(/Step 2 of 3/i)).toBeInTheDocument();
  });

  fireEvent.click(screen.getByRole('button', { name: /Validate & Review Payment/i }));
  await waitFor(() => {
    expect(screen.getByText(/Step 3 of 3/i)).toBeInTheDocument();
  });
}

describe('CheckoutPage Verification, Direct Payment & Timeout Flow', () => {
  beforeEach(() => {
    pushToastMock.mockClear();
    clearCartMock.mockClear();
    reverseGeocodeMock.mockClear();
    validateCheckoutMock.mockReset();
    createPaymentIntentMock.mockReset();
    dispatchNotificationMock.mockClear();
    verifyPaymentMock.mockReset();
    vi.mocked(placeTransactionalOrder).mockReset();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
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

  it('creates COD order immediately with Waiting for despatch status and sends Telegram notification', async () => {
    validateCheckoutMock.mockResolvedValue(sampleQuote);
    createPaymentIntentMock.mockResolvedValue({
      intent_id: 'pi_cod_1',
      order_id: 'PD-111222',
      provider: 'cod',
      amount: 194.25,
      currency: 'AED',
      status: 'Pending',
      sandbox_mode: true,
    });
    vi.mocked(placeTransactionalOrder).mockResolvedValue('order_cod_1');

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    await advanceCheckoutToStep3();
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(placeTransactionalOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: 'cod',
          paymentStatus: 'Pending',
          orderStatus: 'Pending',
        }),
      );
    });

    expect(dispatchNotificationMock).toHaveBeenCalledTimes(1);
    expect(clearCartMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('order-confirmed-panel')).toBeInTheDocument();
    expect(screen.getAllByText(/Waiting for despatch/i).length).toBeGreaterThan(0);
  });

  it('redirects directly to N-Genius payment page WITHOUT creating order or sending Telegram before payment succeeds', async () => {
    validateCheckoutMock.mockResolvedValue(sampleQuote);
    createPaymentIntentMock.mockResolvedValue({
      intent_id: 'pi_petdrop_direct_1',
      order_id: 'PD-333444',
      provider: 'network_international',
      amount: 194.25,
      currency: 'AED',
      status: 'Awaiting Payment',
      sandbox_mode: true,
      ngenius_configured: true,
      gateway_reference: 'ng_ref_direct_1',
      payment_url: 'https://pay.sandbox.ngenius-payments.com/hpp/12345',
      gateway_state: 'STARTED',
    });

    const onRedirectMock = vi.fn();

    render(
      <MemoryRouter>
        <CheckoutPage onRedirectToGateway={onRedirectMock} />
      </MemoryRouter>,
    );

    await advanceCheckoutToStep3();

    const ngeniusRadio = screen.getByLabelText(/Network International \(N-Genius Online Sandbox\)/i);
    fireEvent.click(ngeniusRadio);
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(onRedirectMock).toHaveBeenCalledWith(
        'https://pay.sandbox.ngenius-payments.com/hpp/12345',
      );
    });

    expect(placeTransactionalOrder).not.toHaveBeenCalled();
    expect(dispatchNotificationMock).not.toHaveBeenCalled();
    expect(clearCartMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('ngenius-redirecting-panel')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pay Now/i })).not.toBeInTheDocument();
  });

  it('defers order creation & Telegram notification in local simulator until card payment is approved', async () => {
    validateCheckoutMock.mockResolvedValue(sampleQuote);
    createPaymentIntentMock.mockResolvedValue({
      intent_id: 'pi_petdrop_ngenius_1',
      order_id: 'PD-123456',
      provider: 'network_international',
      amount: 194.25,
      currency: 'AED',
      status: 'Awaiting Payment',
      sandbox_mode: true,
      ngenius_configured: false,
      gateway_reference: 'ng_sim_123456',
      gateway_state: 'SANDBOX_SIMULATION_READY',
    });

    verifyPaymentMock.mockResolvedValue({
      verified: true,
      intent_id: 'pi_petdrop_ngenius_1',
      order_id: 'PD-123456',
      status: 'Paid',
      provider: 'network_international',
      sandbox_mode: true,
      ngenius_configured: false,
      gateway_reference: 'ng_sim_123456',
      gateway_state: 'SANDBOX_SIMULATED_PURCHASED',
      result_message: 'Approved in local N-Genius test simulator.',
    });

    vi.mocked(placeTransactionalOrder).mockResolvedValue('order_doc_1');

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    await advanceCheckoutToStep3();

    const ngeniusRadio = screen.getByLabelText(/Network International \(N-Genius Online Sandbox\)/i);
    fireEvent.click(ngeniusRadio);
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(screen.getByTestId('ngenius-local-simulator-box')).toBeInTheDocument();
    });

    // Order must NOT be generated or Telegram sent before approval
    expect(placeTransactionalOrder).not.toHaveBeenCalled();
    expect(dispatchNotificationMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Simulate Approved Card Payment/i }));
    await waitFor(() => {
      expect(verifyPaymentMock).toHaveBeenCalledWith(
        expect.objectContaining({
          intent_id: 'pi_petdrop_ngenius_1',
          simulated_outcome: 'approve',
        }),
      );
    });

    await waitFor(() => {
      expect(placeTransactionalOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentMethod: 'card_gateway',
          paymentStatus: 'Paid',
          orderStatus: 'Confirmed',
          gatewayProvider: 'network_international',
          intentId: 'pi_petdrop_ngenius_1',
        }),
      );
    });

    expect(dispatchNotificationMock).toHaveBeenCalledTimes(1);
    expect(clearCartMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('order-confirmed-panel')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

  it('creates order + sends Telegram when returning from N-Genius with Paid status and saved pending session', async () => {
    window.sessionStorage.setItem(
      'petdrop_ngenius_pending',
      JSON.stringify({
        orderNumber: 'PD-998877',
        idempotencyKey: 'idem_998877',
        userId: 'user_checkout_1',
        items: sampleQuote.items,
        customerSnapshot: {
          name: 'Sara Al Mansoori',
          email: 'customer@petdrop.ae',
          phone: '+971 50 482 1934',
        },
        shippingAddressSnapshot: {
          full_name: 'Sara Al Mansoori',
          phone: '+971 50 482 1934',
          country: 'United Arab Emirates',
          emirate: 'Dubai',
          city: 'Dubai',
          street: 'Villa 14, Al Wasl Road',
        },
        deliveryMethod: 'standard',
        subtotal: 185,
        discount: 0,
        shippingFee: 0,
        tax: 9.25,
        total: 194.25,
        currency: 'AED',
        requiresPrescription: false,
        serverSignature: 'sig_test_ngenius_1',
        intentId: 'pi_petdrop_live_99',
        gatewayProvider: 'network_international',
        gatewayReference: '998877aabbcc',
      }),
    );

    verifyPaymentMock.mockResolvedValue({
      verified: true,
      intent_id: 'pi_petdrop_live_99',
      order_id: 'PD-998877',
      status: 'Paid',
      provider: 'network_international',
      sandbox_mode: true,
      ngenius_configured: true,
      gateway_reference: '998877aabbcc',
      gateway_state: 'PURCHASED',
      card_scheme: 'VISA',
      card_pan: '411111******1111',
      note: 'Verified live status from N-Genius Sandbox (PURCHASED).',
    });
    vi.mocked(placeTransactionalOrder).mockResolvedValue('order_paid_99');

    render(
      <MemoryRouter
        initialEntries={[
          '/checkout?payment_return=ngenius&order_number=PD-998877&intent_id=pi_petdrop_live_99&ref=998877aabbcc',
        ]}
      >
        <CheckoutPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(placeTransactionalOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          orderNumber: 'PD-998877',
          paymentMethod: 'card_gateway',
          paymentStatus: 'Paid',
          orderStatus: 'Confirmed',
          intentId: 'pi_petdrop_live_99',
        }),
      );
    });

    expect(dispatchNotificationMock).toHaveBeenCalledTimes(1);
    expect(clearCartMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('order-confirmed-panel')).toBeInTheDocument();
    expect(screen.getByText(/Order PD-998877/i)).toBeInTheDocument();
    expect(screen.getByText(/VISA 411111\*\*\*\*\*\*1111/i)).toBeInTheDocument();
  });

  it('shows Payment Pending while unpaid and cancels order without creating Firestore order or sending Telegram when timeout expires', async () => {
    window.sessionStorage.setItem(
      'petdrop_ngenius_pending',
      JSON.stringify({
        orderNumber: 'PD-776655',
        idempotencyKey: 'idem_776655',
        userId: 'user_checkout_1',
        items: sampleQuote.items,
        customerSnapshot: {
          name: 'Sara Al Mansoori',
          email: 'customer@petdrop.ae',
          phone: '+971 50 482 1934',
        },
        shippingAddressSnapshot: {
          full_name: 'Sara Al Mansoori',
          phone: '+971 50 482 1934',
          country: 'United Arab Emirates',
          emirate: 'Dubai',
          city: 'Dubai',
          street: 'Villa 14, Al Wasl Road',
        },
        deliveryMethod: 'standard',
        subtotal: 185,
        discount: 0,
        shippingFee: 0,
        tax: 9.25,
        total: 194.25,
        currency: 'AED',
        requiresPrescription: false,
        serverSignature: 'sig_test_ngenius_1',
        intentId: 'pi_petdrop_pending_1',
        gatewayProvider: 'network_international',
        gatewayReference: '776655pending',
      }),
    );

    verifyPaymentMock.mockResolvedValue({
      verified: false,
      intent_id: 'pi_petdrop_pending_1',
      order_id: 'PD-776655',
      status: 'Awaiting Payment',
      provider: 'network_international',
      sandbox_mode: true,
      ngenius_configured: true,
      gateway_reference: '776655pending',
      gateway_state: 'STARTED',
      note: 'Awaiting customer payment completion.',
    });

    render(
      <MemoryRouter
        initialEntries={[
          '/checkout?payment_return=ngenius&order_number=PD-776655&intent_id=pi_petdrop_pending_1&ref=776655pending',
        ]}
      >
        <CheckoutPage pendingPollIntervalMs={60} pendingTimeoutMs={220} />
      </MemoryRouter>,
    );

    // Initially renders Payment Pending
    expect(screen.getByRole('heading', { name: /Payment Pending/i })).toBeInTheDocument();

    // After timeout expires while still Awaiting Payment, cancels order
    await waitFor(
      () => {
        expect(screen.getByTestId('payment-cancelled-panel')).toBeInTheDocument();
      },
      { timeout: 1500 },
    );
    expect(screen.getByText(/Order Cancelled — Payment Not Done/i)).toBeInTheDocument();
    expect(placeTransactionalOrder).not.toHaveBeenCalled();
    expect(dispatchNotificationMock).not.toHaveBeenCalled();
    expect(clearCartMock).not.toHaveBeenCalled();
  });

  it('renders gateway notice with recovery options when N-Genius order creation fails with badTokenRequest', async () => {
    validateCheckoutMock.mockResolvedValue({
      valid: true,
      items: [
        {
          product_id: SEED_PRODUCTS[0].id,
          sku: SEED_PRODUCTS[0].sku,
          name: SEED_PRODUCTS[0].name,
          unit_price: SEED_PRODUCTS[0].price,
          quantity: 1,
          line_total: SEED_PRODUCTS[0].price,
        },
      ],
      subtotal: SEED_PRODUCTS[0].price,
      discount: 0,
      shipping_fee: 15,
      tax: 9.25,
      total: 194.25,
      currency: 'AED',
      requires_prescription: false,
      server_signature: 'sig_test_123',
    });

    createPaymentIntentMock.mockRejectedValueOnce(
      new Error(
        'N-Genius order creation failed: N-Genius identity auth failed (HTTP 400): [badTokenRequest] Bad token request. Ensure NGENIUS_API_KEY is your Base64 Service Account API Key from your Live N-Genius Portal.',
      ),
    );

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    await advanceCheckoutToStep3();

    const cardRadio = screen.getByLabelText(/Network International \(N-Genius Online Sandbox\)/i);
    fireEvent.click(cardRadio);
    fireEvent.click(screen.getByRole('button', { name: /Place Order/i }));

    await waitFor(() => {
      expect(screen.getByText(/N-Genius Payment Gateway Notice/i)).toBeInTheDocument();
      expect(screen.getByText(/badTokenRequest/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Switch to Cash on Delivery \(COD\)/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Complete with Test Payment Simulator/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Switch to Cash on Delivery \(COD\)/i }));
    expect(screen.queryByText(/N-Genius Payment Gateway Notice/i)).not.toBeInTheDocument();
  });

  it('scrolls to upper section when transitioning between Step 1, Step 2, and Step 3', async () => {
    const scrollToSpy = vi.fn();
    window.scrollTo = scrollToSpy;

    validateCheckoutMock.mockResolvedValue({
      valid: true,
      items: [
        {
          product_id: SEED_PRODUCTS[0].id,
          sku: SEED_PRODUCTS[0].sku,
          name: SEED_PRODUCTS[0].name,
          unit_price: SEED_PRODUCTS[0].price,
          quantity: 1,
          line_total: SEED_PRODUCTS[0].price,
        },
      ],
      subtotal: SEED_PRODUCTS[0].price,
      discount: 0,
      shipping_fee: 15,
      tax: 9.25,
      total: 194.25,
      currency: 'AED',
      requires_prescription: false,
      server_signature: 'sig_test_123',
    });

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalled();
    });
    scrollToSpy.mockClear();

    await advanceCheckoutToStep3();

    // Verify scrollTo was called during Step 2 and Step 3 transitions
    expect(scrollToSpy).toHaveBeenCalled();
    expect(screen.getByText(/Step 3 of 3/i)).toBeInTheDocument();

    // Verify returning back to Step 2 also triggers upper scroll
    scrollToSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /^Back$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Step 2 of 3/i)).toBeInTheDocument();
      expect(scrollToSpy).toHaveBeenCalled();
    });
  });
});


