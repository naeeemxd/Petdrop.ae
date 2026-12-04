import '@testing-library/jest-dom/vitest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_REVIEWS,
} from '../data/seedCatalog';
import { StoreProvider } from '../context/StoreContext';
import { AdminPrescriptionsQueue } from '../components/admin/AdminPrescriptionsQueue';
import {
  ProductSpecificationsEditor,
  specRecordToRows,
  specRowsToRecord,
} from '../components/admin/ProductSpecificationsEditor';
import { TrustedBrandsCarousel } from '../components/common/TrustedBrandsCarousel';
import { ProductCard } from '../components/products/ProductCard';
import { HomePage } from '../pages/HomePage';
import { ProductDetailPage } from '../pages/ProductDetailPage';
import { ShopPage } from '../pages/ShopPage';
import { isSupportedImageCandidate, prepareImageForUpload } from '../utils/imageUpload';
import {
  buildOrderNotificationContent,
  dispatchOrderNotifications,
} from '../server/orderNotifications';
import { createApp } from '../../server';

beforeAll(() => {
  if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  }
});

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <StoreProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </StoreProvider>
    </QueryClientProvider>,
  );
}

describe('PetDrop Storefront UI', () => {
  it('renders hero headline and primary trust highlights', () => {
    renderWithProviders(<HomePage />);
    expect(
      screen.getByText(/Everything Your Pet Needs, All in One Place\./i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Authentic Products/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Best Sellers/i })).toBeInTheDocument();
  });

  it('renders newly added categories beyond the first 10 on HomePage', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(['storefront-catalog', false], {
      products: SEED_PRODUCTS,
      categories: [
        ...SEED_CATEGORIES,
        {
          id: 'cat-bird-avian',
          name: 'Bird & Avian',
          slug: 'bird-avian',
          description: 'Seed mixes and cage essentials.',
          image: SEED_CATEGORIES[0].image,
          display_order: 11,
          active: true,
        },
        {
          id: 'cat-hidden-draft',
          name: 'Hidden Draft Category',
          slug: 'hidden-draft',
          description: 'Should not show publicly.',
          image: SEED_CATEGORIES[0].image,
          display_order: 12,
          active: false,
        },
      ],
      brands: SEED_BRANDS,
      banners: SEED_BANNERS,
      settings: DEFAULT_STORE_SETTINGS,
      reviews: SEED_REVIEWS,
      isFirestoreSeeded: true,
    });

    render(
      <QueryClientProvider client={qc}>
        <StoreProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Bird & Avian')).toBeInTheDocument();
    expect(screen.queryByText('Hidden Draft Category')).not.toBeInTheDocument();
  });

  it('renders custom active brand icons at the end of HomePage and excludes inactive brands', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(['storefront-catalog', false], {
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      brands: [
        ...SEED_BRANDS,
        {
          id: 'brand-atlas-vet',
          name: 'Atlas Pet Nutrition',
          slug: 'atlas-pet-nutrition',
          logo: '/api/v1/media/med_atlas_logo',
          description: 'European holistic recipes.',
          active: true,
        },
        {
          id: 'brand-inactive-draft',
          name: 'Hidden Test Brand',
          slug: 'hidden-test-brand',
          description: 'Should stay hidden.',
          active: false,
        },
      ],
      banners: SEED_BANNERS,
      settings: DEFAULT_STORE_SETTINGS,
      reviews: SEED_REVIEWS,
      isFirestoreSeeded: true,
    });

    render(
      <QueryClientProvider client={qc}>
        <StoreProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Atlas Pet Nutrition')).toBeInTheDocument();
    expect(screen.getByAltText('Atlas Pet Nutrition logo')).toHaveAttribute(
      'src',
      '/api/v1/media/med_atlas_logo',
    );
    expect(screen.queryByText('Hidden Test Brand')).not.toBeInTheDocument();
  });

  it('auto-slides TrustedBrandsCarousel periodically and supports manual navigation', () => {
    vi.useFakeTimers();
    try {
      const sixBrands = [
        ...SEED_BRANDS,
        {
          id: 'brand-atlas-vet',
          name: 'Atlas Pet Nutrition',
          slug: 'atlas-pet-nutrition',
          description: 'European holistic recipes.',
          active: true,
        },
      ];

      render(
        <MemoryRouter>
          <TrustedBrandsCarousel brands={sixBrands} />
        </MemoryRouter>,
      );

      const track = screen.getByTestId('brands-carousel-track');
      expect(track).toHaveAttribute('data-active-index', '0');

      act(() => {
        vi.advanceTimersByTime(3300);
      });
      expect(track).toHaveAttribute('data-active-index', '1');

      act(() => {
        vi.advanceTimersByTime(3300);
      });
      expect(track).toHaveAttribute('data-active-index', '2');

      // Wraps back to slide 0 after reaching the final slide
      act(() => {
        vi.advanceTimersByTime(3300);
      });
      expect(track).toHaveAttribute('data-active-index', '0');

      // Manual Previous / Next buttons step cleanly
      fireEvent.click(screen.getByRole('button', { name: /Next partner brands/i }));
      expect(track).toHaveAttribute('data-active-index', '1');

      fireEvent.click(screen.getByRole('button', { name: /Previous partner brands/i }));
      expect(track).toHaveAttribute('data-active-index', '0');

      // Touch interactions (as on iPhone Safari) must not pause auto-sliding
      fireEvent.touchStart(track);
      fireEvent.pointerEnter(track, { pointerType: 'touch' });
      act(() => {
        vi.advanceTimersByTime(3300);
      });
      expect(track).toHaveAttribute('data-active-index', '1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('continues auto-sliding when prefers-reduced-motion is active on iOS devices', () => {
    vi.useFakeTimers();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(
        <MemoryRouter>
          <TrustedBrandsCarousel brands={SEED_BRANDS} />
        </MemoryRouter>,
      );

      const track = screen.getByTestId('brands-carousel-track');
      expect(track).toHaveAttribute('data-active-index', '0');

      act(() => {
        vi.advanceTimersByTime(3300);
      });
      expect(track).toHaveAttribute('data-active-index', '1');
    } finally {
      window.matchMedia = originalMatchMedia;
      vi.useRealTimers();
    }
  });

  it('renders catalog items and filter sidebar on ShopPage', () => {
    renderWithProviders(<ShopPage />);
    expect(screen.getByText(/All Pet Essentials/i)).toBeInTheDocument();
    expect(screen.getByText(/Wild Salmon & Sweet Potato Adult Dog Formula/i)).toBeInTheDocument();
  });

  it('gates Add to Cart and Buy Now until prescription approval on prescription products', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rxProduct = SEED_PRODUCTS.find((p) => p.prescription_required)!;

    render(
      <QueryClientProvider client={qc}>
        <StoreProvider>
          <MemoryRouter initialEntries={[`/product/${rxProduct.slug}`]}>
            <Routes>
              <Route path="/product/:slug" element={<ProductDetailPage />} />
            </Routes>
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Veterinary Prescription Required/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In to Upload Prescription/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add to Cart/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Buy Now/i })).toBeDisabled();
  });

  it('routes prescription ProductCards to Upload Rx while keeping regular items quick-addable', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rxProduct = SEED_PRODUCTS.find((p) => p.prescription_required)!;
    const regularProduct = SEED_PRODUCTS.find((p) => !p.prescription_required && p.stock > 0)!;

    render(
      <QueryClientProvider client={qc}>
        <StoreProvider>
          <MemoryRouter>
            <ProductCard product={rxProduct} />
            <ProductCard product={regularProduct} />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('link', { name: /Upload Rx/i })).toHaveAttribute(
      'href',
      `/product/${rxProduct.slug}`,
    );
    expect(screen.getByRole('button', { name: /^Add$/i })).toBeEnabled();
  });

  it('renders inline prescription verification thumbnail and modal controls in AdminPrescriptionsQueue', () => {
    render(
      <AdminPrescriptionsQueue
        prescriptions={[
          {
            id: 'rx_test_1',
            user_id: 'user_123',
            product_id: 'prod-oasis-flea-tick-rx',
            product_name: 'Broad-Spectrum Ectoparasite Chewable Tablets (Rx)',
            pet_name: 'Milo',
            pet_species: 'dog',
            clinic_name: 'Dubai Paws Clinic',
            file_name: 'milo_rx.jpg',
            file_mime: 'image/jpeg',
            file_size_bytes: 12000,
            private_storage_ref: 'private://prescriptions/rx_test_1_milo_rx.jpg',
            status: 'Uploaded',
          },
        ]}
        reviewerUid="admin_1"
        onReview={async () => {}}
        onRefresh={() => {}}
        pushToast={() => {}}
      />,
    );

    expect(screen.getByText(/Milo \(dog\) · milo_rx\.jpg/i)).toBeInTheDocument();
    expect(screen.getByText(/Medicine: Broad-Spectrum Ectoparasite Chewable Tablets \(Rx\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Inspect prescription image for Milo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Approve/i })).toBeEnabled();
  });

  it('converts product specification rows cleanly and renders specification editor controls', () => {
    const rows = specRecordToRows({
      Source: 'PetDrop Admin',
      Storage: 'Below 25°C',
      Origin: 'Germany',
    });
    expect(rows.map((r) => r.key)).toEqual(['Storage', 'Origin']);
    expect(specRowsToRecord([...rows, { id: 'blank', key: '  ', value: 'ignored' }])).toEqual({
      Storage: 'Below 25°C',
      Origin: 'Germany',
    });

    render(<ProductSpecificationsEditor rows={rows} onChange={() => {}} />);
    expect(screen.getByDisplayValue('Storage')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Below 25°C')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Specification/i })).toBeInTheDocument();
  });
});

describe('PetDrop Express API Security & Endpoints', () => {
  it('blocks unauthenticated checkout validation with 401', async () => {
    const app = createApp();
    const server = app.listen(0);
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    try {
      const healthRes = await fetch(`http://127.0.0.1:${port}/api/v1/health/`);
      expect(healthRes.status).toBe(200);
      const healthJson = await healthRes.json();
      expect(healthJson.domain).toBe('petdrop.ae');
      expect(healthJson.restricted_medicine_sales_enabled).toBe(false);

      const unauthCheckout = await fetch(`http://127.0.0.1:${port}/api/v1/checkout/validate/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ product_id: 'prod-verdant-salmon-dog', quantity: 1 }] }),
      });
      expect(unauthCheckout.status).toBe(401);

      const badWebhook = await fetch(`http://127.0.0.1:${port}/api/v1/payments/webhook/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-petdrop-signature': 'tampered' },
        body: JSON.stringify({ event_type: 'payment.succeeded' }),
      });
      expect(badWebhook.status).toBe(403);

      const unauthUpload = await fetch(
        `http://127.0.0.1:${port}/api/v1/admin/products/upload-image/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file_name: 'sample.jpg',
            file_mime: 'image/jpeg',
            content_base64: 'AAAA',
          }),
        },
      );
      expect(unauthUpload.status).toBe(401);

      const unauthDelete = await fetch(
        `http://127.0.0.1:${port}/api/v1/admin/catalog/delete/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_id: 'prod-verdant-salmon-dog' }),
        },
      );
      expect(unauthDelete.status).toBe(401);

      const sitemapRes = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
      expect(sitemapRes.status).toBe(200);
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain('https://petdrop.ae/');

      const badMediaRes = await fetch(`http://127.0.0.1:${port}/api/v1/media/bad$id`);
      expect(badMediaRes.status).toBe(400);

      const missingMediaRes = await fetch(`http://127.0.0.1:${port}/api/v1/media/med_missing_item`);
      expect(missingMediaRes.status).toBe(404);

      const unauthNotifyRes = await fetch(`http://127.0.0.1:${port}/api/v1/notifications/dispatch/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_type: 'order_created', subject: 'Test' }),
      });
      expect(unauthNotifyRes.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('escapes HTML safely and dispatches order notifications to admin email and Telegram bot', async () => {
    const content = buildOrderNotificationContent({
      authenticatedEmail: 'buyer@example.com',
      isAdmin: false,
      subject: 'Order\r\nBcc: attacker@evil.test',
      eventType: 'order_created',
      defaultAdminEmail: 'naeemkk10000@gmail.com',
      order: {
        order_number: 'PD-901234',
        customer_name: '<script>alert(1)</script> Sara',
        customer_email: 'buyer@example.com',
        customer_phone: '+971500000000',
        delivery_method: 'express',
        payment_method: 'cod',
        shipping_address: {
          emirate: 'Dubai',
          city: 'Dubai',
          street: 'Al Wasl Rd',
        },
        items: [
          {
            name: 'Salmon & Oat Formula',
            variant_label: '2 kg',
            quantity: 2,
            unit_price: 80,
            line_total: 160,
          },
        ],
        subtotal: 160,
        shipping_fee: 35,
        tax: 9.75,
        total: 204.75,
        currency: 'AED',
      },
    });

    expect(content.customerSubject).not.toMatch(/[\r\n]/);
    expect(content.htmlBody).toContain('&lt;script&gt;alert(1)&lt;/script&gt; Sara');
    expect(content.htmlBody).not.toContain('<script>');
    expect(content.plainText).toContain('New PetDrop Order: PD-901234');
    expect(content.plainText).toContain('2x Salmon & Oat Formula (2 kg) — AED 160.00');

    const prevToken = process.env.TELEGRAM_BOT_TOKEN;
    const prevChatId = process.env.TELEGRAM_CHAT_ID;
    const originalFetch = globalThis.fetch;
    process.env.TELEGRAM_BOT_TOKEN = '123456:TEST_BOT_TOKEN';
    process.env.TELEGRAM_CHAT_ID = '99887766';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const result = await dispatchOrderNotifications({
        authenticatedEmail: 'buyer@example.com',
        isAdmin: false,
        requestedRecipientEmail: 'other-person@evil.test',
        subject: 'PetDrop Order Confirmation PD-901234',
        eventType: 'order_created',
        defaultAdminEmail: 'naeemkk10000@gmail.com',
        order: {
          order_number: 'PD-901234',
          customer_name: 'Sara',
          customer_email: 'buyer@example.com',
          customer_phone: '+971500000000',
          delivery_method: 'standard',
          payment_method: 'cod',
          total: 204.75,
          currency: 'AED',
        },
      });

      // Non-admin callers cannot relay to arbitrary recipient emails
      expect(result.to).toBe('buyer@example.com');
      expect(result.admin_to).toBe('naeemkk10000@gmail.com');
      expect(result.telegram_mode).toBe('telegram_bot');
      expect(result.telegram_sent).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://api.telegram.org/bot123456:TEST_BOT_TOKEN/sendMessage',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    } finally {
      globalThis.fetch = originalFetch;
      if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = prevToken;
      if (prevChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
      else process.env.TELEGRAM_CHAT_ID = prevChatId;
    }
  });

  it('recognizes iPhone HEIC and blank-MIME photos and falls back cleanly for standard images', async () => {
    const heicFile = new File([new Uint8Array([1, 2, 3, 4])], 'IMG_1024.HEIC', { type: '' });
    expect(isSupportedImageCandidate(heicFile)).toBe(true);
    await expect(prepareImageForUpload(heicFile)).rejects.toThrow(/HEIC\/HEIF/i);

    const jpgFile = new File([new Uint8Array([255, 216, 255, 224])], 'photo.jpg', {
      type: 'image/jpg',
    });
    const prepared = await prepareImageForUpload(jpgFile);
    expect(prepared.file_mime).toBe('image/jpeg');
    expect(prepared.content_base64.startsWith('data:')).toBe(true);
  });
});

import {
  validateCheckoutStep1Input,
  validateDeliveryPhone,
} from '../utils/checkoutValidation';

describe('Checkout Phone & Address Verification + Reverse Geocode Security', () => {
  it('validates real UAE/international numbers and rejects fake or incomplete phone numbers', () => {
    expect(validateDeliveryPhone('+971 50 482 1934').valid).toBe(true);
    expect(validateDeliveryPhone('0553679851').valid).toBe(true);
    expect(validateDeliveryPhone('+971 4 321 9876').valid).toBe(true);
    expect(validateDeliveryPhone('+44 7700 900415').valid).toBe(true);

    expect(validateDeliveryPhone('').valid).toBe(false);
    expect(validateDeliveryPhone('+971 50 ').valid).toBe(false);
    expect(validateDeliveryPhone('+971 50 123 4567').valid).toBe(false);
    expect(validateDeliveryPhone('+971 55 555 5555').valid).toBe(false);
    expect(validateDeliveryPhone('+971 50 000 0000').valid).toBe(false);
    expect(validateDeliveryPhone('+971 50 121 2121').valid).toBe(false);
    expect(validateDeliveryPhone('+971 51 482 1934').valid).toBe(false);
    expect(validateDeliveryPhone('12345').valid).toBe(false);
  });

  it('requires meaningful non-placeholder contact and address fields before Step 2', () => {
    const incomplete = validateCheckoutStep1Input({
      full_name: 'Sara',
      email: 'sara@example.com',
      phone: '+971 50 123 4567',
      country: 'United Arab Emirates',
      emirate: 'Dubai',
      city: 'Dubai',
      street: '',
    });
    expect(incomplete.valid).toBe(false);
    expect(incomplete.errors.phone).toBeTruthy();
    expect(incomplete.errors.street).toBeTruthy();

    const placeholder = validateCheckoutStep1Input({
      full_name: 'Sara',
      email: 'sara@example.com',
      phone: '+971 50 482 1934',
      country: 'United Arab Emirates',
      emirate: 'Dubai',
      city: 'test',
      street: 'asdfgh',
    });
    expect(placeholder.valid).toBe(false);
    expect(placeholder.errors.city).toBeTruthy();
    expect(placeholder.errors.street).toBeTruthy();

    const valid = validateCheckoutStep1Input({
      full_name: 'Sara Al Mansoori',
      email: 'sara@example.com',
      phone: '+971 50 482 1934',
      country: 'United Arab Emirates',
      emirate: 'Dubai',
      city: 'Dubai',
      street: 'Villa 14, Al Wasl Road',
    });
    expect(valid.valid).toBe(true);
    expect(valid.firstError).toBeUndefined();
  });

  it('blocks unauthenticated reverse-geocode requests with 401', async () => {
    const app = createApp();
    const server = app.listen(0);
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/maps/reverse-geocode/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: 25.2048, lng: 55.2708 }),
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });
});



