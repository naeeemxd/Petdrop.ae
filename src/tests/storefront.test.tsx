import '@testing-library/jest-dom/vitest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  DEFAULT_STORE_SETTINGS,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SHOWCASE_CARDS,
  SEED_STARTER_BUNDLES,
} from '../data/seedCatalog';
import { StoreProvider } from '../context/StoreContext';
import { AdminCategoriesPanel } from '../components/admin/AdminCategoriesPanel';
import { AdminHomeSectionsPanel } from '../components/admin/AdminHomeSectionsPanel';
import { AdminInventoryPanel } from '../components/admin/AdminInventoryPanel';
import { AdminOrdersPanel } from '../components/admin/AdminOrdersPanel';
import { AdminPrescriptionsQueue } from '../components/admin/AdminPrescriptionsQueue';
import { AdminShowcaseCardsPanel } from '../components/admin/AdminShowcaseCardsPanel';
import { AdminStarterBundlesPanel } from '../components/admin/AdminStarterBundlesPanel';
import { ProductCategoriesSelector } from '../components/admin/ProductCategoriesSelector';
import {
  ProductSpecificationsEditor,
  specRecordToRows,
  specRowsToRecord,
} from '../components/admin/ProductSpecificationsEditor';
import { TrustedBrandsCarousel } from '../components/common/TrustedBrandsCarousel';
import { CategoryShowcaseCards } from '../components/home/CategoryShowcaseCards';
import { ProductCard } from '../components/products/ProductCard';
import { HomePage } from '../pages/HomePage';
import { ProductDetailPage } from '../pages/ProductDetailPage';
import { ShopPage } from '../pages/ShopPage';
import { getProductCategoryIds, normalizeCategorySelection } from '../utils/catalogHelpers';
import { isSupportedImageCandidate, prepareImageForUpload } from '../utils/imageUpload';
import { DeliveryTrackingCard } from '../components/orders/DeliveryTrackingCard';
import {
  buildOrderNotificationContent,
  dispatchOrderNotifications,
  resolveTelegramChatIds,
  sendTelegramOrderMessage,
} from '../server/orderNotifications';
import {
  isValidTrackingNumber,
  parseMaxExTrackingHtml,
} from '../server/maxexTracking';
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
  it('renders full-bleed hero image train with headline, subtitle, two CTA buttons, and trust highlights overlaid inside', () => {
    renderWithProviders(<HomePage />);
    const heroSection = screen.getByTestId('home-hero-section');
    const heroTrain = within(heroSection).getByTestId('hero-image-train');
    expect(heroTrain.className).toContain('absolute');
    expect(heroTrain.className).toContain('inset-0');
    expect(Number(heroTrain.getAttribute('data-slide-count'))).toBeGreaterThanOrEqual(3);
    expect(within(heroTrain).getAllByRole('img').length).toBeGreaterThanOrEqual(3);
    expect(
      within(heroSection).getByRole('heading', {
        level: 1,
        name: /Everything Your Pet Needs, All in One Place\./i,
      }),
    ).toBeInTheDocument();
    expect(within(heroSection).getByText(/Healthy Pets\. Happy Lives\./i)).toBeInTheDocument();
    expect(within(heroSection).getByRole('link', { name: /Shop Now/i })).toHaveAttribute('href', '/shop');
    expect(within(heroSection).getByRole('link', { name: /Explore Pet Care/i })).toHaveAttribute('href', '/care');
    expect(within(heroSection).getByText(/Authentic Products/i)).toBeInTheDocument();
    expect(within(heroSection).getByText(/Vet-Approved/i)).toBeInTheDocument();
    expect(within(heroSection).getByText(/Free UAE Delivery/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Best Sellers/i })).toBeInTheDocument();
  });

  it('supports interactive PetFoodFinder estimation, Best Sellers filtering, Weekly Deals, and Starter Bundles', () => {
    renderWithProviders(<HomePage />);

    // Interactive PetFoodFinder recalculates bag feeding duration when pet type changes
    expect(screen.getByTestId('feeding-estimate-text')).toHaveTextContent(/12 kg adult dog/i);
    fireEvent.change(screen.getByLabelText('Pet Type'), { target: { value: 'cat' } });
    expect(screen.getByTestId('feeding-estimate-text')).toHaveTextContent(/cat:/i);

    // Best Sellers quick filter pills & section renders
    const filterGroup = screen.getByRole('group', { name: /Filter best sellers/i });
    expect(filterGroup).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Cats$/i }));
    expect(
      screen.getAllByRole('link', { name: /Indoor Turkey & Pumpkin Feline Nutrition/i }).length,
    ).toBeGreaterThan(0);

    // Weekly deals countdown & Starter Bundles & Track Order & Birthday Club
    expect(screen.getByTestId('weekly-deals-countdown')).toBeInTheDocument();
    expect(screen.getByText(/Puppy Starter Kit/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Enter Order Number/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email address for Pet Birthday Club/i)).toBeInTheDocument();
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
      starterBundles: SEED_STARTER_BUNDLES,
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
      starterBundles: SEED_STARTER_BUNDLES,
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

  it('filters existing food, toys, and medicines by selected animal and builds starter bundles in Admin', async () => {
    const onSaveBundle = vi.fn().mockResolvedValue(undefined);
    const onNotify = vi.fn();

    render(
      <AdminStarterBundlesPanel
        products={SEED_PRODUCTS}
        starterBundles={SEED_STARTER_BUNDLES}
        formatPrice={(n) => `AED ${Number(n).toFixed(2)}`}
        onRefreshCatalog={() => {}}
        onNotify={onNotify}
        onSaveBundle={onSaveBundle}
      />,
    );

    // Select Cat animal — dog-only products disappear from picker, cat/both products show up
    const animalGroup = screen.getByRole('group', { name: /Select Animal/i });
    fireEvent.click(within(animalGroup).getByRole('button', { name: /^Cat /i }));
    const picker = screen.getByTestId('bundle-product-picker');
    expect(
      within(picker).queryByText(/Wild Salmon & Sweet Potato Adult Dog Formula/i),
    ).not.toBeInTheDocument();
    expect(
      within(picker).getByText(/Indoor Turkey & Pumpkin Feline Nutrition/i),
    ).toBeInTheDocument();

    // Filter existing products to Toys and pick a cat toy
    fireEvent.click(screen.getByRole('button', { name: /^Toys \(/i }));
    fireEvent.click(
      within(picker).getByRole('button', { name: /Natural Felted Merino Play Ball Trio/i }),
    );

    // Filter existing products to Medicines and pick a medicine compatible with Cat ('both')
    fireEvent.click(screen.getByRole('button', { name: /^Medicines \(/i }));
    fireEvent.click(
      within(picker).getByRole('button', { name: /Veterinary Otic Anti-Inflammatory Suspension/i }),
    );

    fireEvent.change(screen.getByLabelText(/Bundle Title/i), {
      target: { value: 'Happy Cat Care & Play Pack' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Create Starter Bundle/i }));
    });

    expect(onSaveBundle).toHaveBeenCalledTimes(1);
    const [savedBundle, isNew] = onSaveBundle.mock.calls[0];
    expect(isNew).toBe(true);
    expect(savedBundle.title).toBe('Happy Cat Care & Play Pack');
    expect(savedBundle.pet_type).toBe('cat');
    expect(savedBundle.product_ids).toEqual(['prod-dune-wool-ball', 'prod-oasis-ear-drops-rx']);
    expect(savedBundle.compare_at_price).toBeGreaterThanOrEqual(savedBundle.bundle_price);
  });

  it('renders custom active starter bundles from StoreContext on HomePage and routes Rx bundles to verification', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(['storefront-catalog', false], {
      products: SEED_PRODUCTS,
      categories: SEED_CATEGORIES,
      brands: SEED_BRANDS,
      starterBundles: [
        ...SEED_STARTER_BUNDLES,
        {
          id: 'bundle-custom-rx-care',
          title: 'Vet Ear Care Starter Bundle',
          slug: 'vet-ear-care-starter-bundle',
          pet_type: 'dog',
          product_ids: ['prod-verdant-salmon-dog', 'prod-oasis-ear-drops-rx'],
          bundle_price: 210,
          compare_at_price: 247,
          description: 'Includes Rx medicine.',
          display_order: 4,
          active: true,
        },
        {
          id: 'bundle-hidden-draft',
          title: 'Hidden Bundle Draft',
          slug: 'hidden-bundle-draft',
          pet_type: 'cat',
          product_ids: ['prod-verdant-indoor-cat'],
          bundle_price: 99,
          compare_at_price: 120,
          display_order: 5,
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
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/product/:slug" element={<div>Rx Product Detail Verification Page</div>} />
            </Routes>
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Vet Ear Care Starter Bundle')).toBeInTheDocument();
    expect(screen.queryByText('Hidden Bundle Draft')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /You save AED 37\.00/i }));
    expect(screen.getByText('Rx Product Detail Verification Page')).toBeInTheDocument();
  });

  it('routes all Shop by Pet links on HomePage to foods-only Shop views', () => {
    renderWithProviders(<HomePage />);

    const shopByPetSection = screen
      .getByRole('heading', { name: /Shop by Pet/i })
      .closest('section')!;
    const expectedPetHrefs: Array<[RegExp, string]> = [
      [/Dogs/i, '/shop?pet=dog&type=food'],
      [/Cats/i, '/shop?pet=cat&type=food'],
      [/Birds/i, '/shop?type=food&q=bird'],
      [/Fish/i, '/shop?type=food&q=fish'],
      [/Small Pets/i, '/shop?pet=small_pet&type=food'],
    ];

    for (const [labelRegex, expectedHref] of expectedPetHrefs) {
      const link = within(shopByPetSection).getByRole('link', { name: labelRegex });
      expect(link).toHaveAttribute('href', expectedHref);
    }
  });

  it('renders Dog Accessories and Pet Care showcase cards with working category routes on HomePage', () => {
    renderWithProviders(<HomePage />);

    const showcaseRegion = screen.getByRole('region', {
      name: /Featured Accessories and Pet Care/i,
    });
    expect(
      within(showcaseRegion).getByRole('link', { name: /Dog Accessories/i }),
    ).toHaveAttribute('href', '/shop?category=cat-accessories');
    expect(
      within(showcaseRegion).getByRole('link', { name: /Pet Care/i }),
    ).toHaveAttribute('href', '/shop?category=cat-grooming');
  });

  it('allows selecting multiple categories in Admin ProductCategoriesSelector and keeps at least one', () => {
    const onChange = vi.fn();
    const onNotify = vi.fn();

    render(
      <ProductCategoriesSelector
        categories={SEED_CATEGORIES}
        selectedIds={['cat-dog-food']}
        onChange={onChange}
        onNotify={onNotify}
      />,
    );

    const group = screen.getByRole('group', { name: /Product Categories/i });
    fireEvent.click(within(group).getByRole('button', { name: /Cat Food/i }));
    expect(onChange).toHaveBeenCalledWith(['cat-dog-food', 'cat-cat-food']);

    // Attempting to deselect the only selected category notifies without emptying
    fireEvent.click(within(group).getByRole('button', { name: /Dog Food/i }));
    expect(onNotify).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);

    expect(normalizeCategorySelection('cat-medicines', ['cat-dog-food', 'cat-cat-food'])).toEqual({
      category_id: 'cat-dog-food',
      category_ids: ['cat-dog-food', 'cat-cat-food', 'cat-medicines'],
    });
    expect(
      getProductCategoryIds({
        category_id: 'cat-dog-food',
        category_ids: ['cat-dog-food', 'cat-cat-food'],
      }),
    ).toEqual(['cat-dog-food', 'cat-cat-food']);
  });

  it('shows multi-category products across each assigned category and filters Shop by Pet to foods only', () => {
    const sharedNutritionProduct = {
      ...SEED_PRODUCTS[0],
      id: 'prod-shared-cat-dog-formula',
      name: 'Dual Pet Urinary & Coat Recovery Nutrition',
      slug: 'dual-pet-urinary-coat-nutrition',
      sku: 'PD-DUAL-001',
      pet_type: 'both' as const,
      product_type: 'food' as const,
      category_id: 'cat-dog-food',
      category_ids: ['cat-dog-food', 'cat-cat-food'],
    };

    const makeQc = () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      qc.setQueryData(['storefront-catalog', false], {
        products: [...SEED_PRODUCTS, sharedNutritionProduct],
        categories: SEED_CATEGORIES,
        brands: SEED_BRANDS,
        starterBundles: SEED_STARTER_BUNDLES,
        banners: SEED_BANNERS,
        settings: DEFAULT_STORE_SETTINGS,
        reviews: SEED_REVIEWS,
        isFirestoreSeeded: true,
      });
      return qc;
    };

    // 1. Appears in Dog Food category
    const { unmount } = render(
      <QueryClientProvider client={makeQc()}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/shop?category=cat-dog-food']}>
            <ShopPage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );
    expect(screen.getAllByText(/Dual Pet Urinary & Coat Recovery Nutrition/i).length).toBeGreaterThan(0);
    unmount();

    // 2. Also appears in Cat Food category
    const { unmount: unmountCat } = render(
      <QueryClientProvider client={makeQc()}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/shop?category=cat-cat-food']}>
            <ShopPage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );
    expect(screen.getAllByText(/Dual Pet Urinary & Coat Recovery Nutrition/i).length).toBeGreaterThan(0);
    unmountCat();

    // 3. Shop by Pet (?pet=dog&type=food) shows dog food only and excludes non-food dog items
    render(
      <QueryClientProvider client={makeQc()}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/shop?pet=dog&type=food']}>
            <ShopPage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );
    expect(screen.getAllByText(/Wild Salmon & Sweet Potato Adult Dog Formula/i).length).toBeGreaterThan(0);
    expect(
      screen.queryByText(/Organic Cotton & Brass Buckle Everyday Harness/i),
    ).not.toBeInTheDocument();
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
    const prevChatId2 = process.env.TELEGRAM_CHAT_ID_2;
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
      if (prevChatId2 === undefined) delete process.env.TELEGRAM_CHAT_ID_2;
      else process.env.TELEGRAM_CHAT_ID_2 = prevChatId2;
    }
  });

  it('dispatches order alerts to two Telegram chat IDs simultaneously via environment variables and settings', async () => {
    // 1. Verify resolveTelegramChatIds handles comma-separated, distinct env vars, and deduplication
    expect(
      resolveTelegramChatIds('10001, 20002', '30003'),
    ).toEqual(expect.arrayContaining(['10001', '20002', '30003']));

    const prevToken = process.env.TELEGRAM_BOT_TOKEN;
    const prevChatId = process.env.TELEGRAM_CHAT_ID;
    const prevChatId2 = process.env.TELEGRAM_CHAT_ID_2;
    const originalFetch = globalThis.fetch;

    process.env.TELEGRAM_BOT_TOKEN = '789012:TEST_BOT_TOKEN';
    process.env.TELEGRAM_CHAT_ID = '111222333';
    process.env.TELEGRAM_CHAT_ID_2 = '444555666';

    const recordedCalls: { url: string; body: { chat_id?: string; text?: string } }[] = [];
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      recordedCalls.push({
        url,
        body: init?.body ? JSON.parse(init.body as string) : null,
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const result = await dispatchOrderNotifications({
        authenticatedEmail: 'buyer2@example.com',
        isAdmin: false,
        subject: 'PetDrop Order Confirmation PD-999888',
        eventType: 'order_created',
        defaultAdminEmail: 'naeemkk10000@gmail.com',
        order: {
          order_number: 'PD-999888',
          customer_name: 'Rashid',
          customer_email: 'buyer2@example.com',
          customer_phone: '+971550000000',
          delivery_method: 'express',
          payment_method: 'card_gateway',
          total: 450.0,
          currency: 'AED',
        },
      });

      expect(result.telegram_mode).toBe('telegram_bot');
      expect(result.telegram_sent).toBe(true);
      expect(result.telegram_sent_count).toBe(2);
      expect(result.telegram_total_recipients).toBe(2);
      expect(result.telegram_chat_ids).toEqual(expect.arrayContaining(['111222333', '444555666']));

      // Verify two HTTP calls were made to Telegram Bot API with the respective chat_ids
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const chatIdsSent = recordedCalls.map((c) => c.body?.chat_id);
      expect(chatIdsSent).toContain('111222333');
      expect(chatIdsSent).toContain('444555666');

      // Also verify comma-separated format in TELEGRAM_CHAT_ID
      process.env.TELEGRAM_CHAT_ID = '777111, 888222';
      delete process.env.TELEGRAM_CHAT_ID_2;
      recordedCalls.length = 0;
      fetchMock.mockClear();

      const commaResult = await sendTelegramOrderMessage('Test order alert');
      expect(commaResult.sent).toBe(true);
      expect(commaResult.sent_count).toBe(2);
      expect(commaResult.chat_ids).toEqual(expect.arrayContaining(['777111', '888222']));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.fetch = originalFetch;
      if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = prevToken;
      if (prevChatId === undefined) delete process.env.TELEGRAM_CHAT_ID;
      else process.env.TELEGRAM_CHAT_ID = prevChatId;
      if (prevChatId2 === undefined) delete process.env.TELEGRAM_CHAT_ID_2;
      else process.env.TELEGRAM_CHAT_ID_2 = prevChatId2;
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

  it('renders custom Admin showcase cards and neutralizes unsafe javascript: destination URLs', () => {
    render(
      <MemoryRouter>
        <CategoryShowcaseCards
          cards={[
            {
              id: 'showcase-birds',
              title: 'Bird & Small Pet Gear',
              subtitle: 'Perches · Feeders · Toys',
              cta_label: 'Browse Gear',
              destination_url: '/shop?type=accessory',
              theme: 'amber',
              dome_side: 'left',
              images: ['/src/assets/images/pet_toys_accessories_1796172769133.jpg'],
              display_order: 1,
              active: true,
            },
            {
              id: 'showcase-unsafe',
              title: 'Safe Fallback Card',
              subtitle: 'Check Safety',
              cta_label: 'Open',
              destination_url: 'javascript:alert(1)',
              theme: 'forest',
              dome_side: 'right',
              images: ['/src/assets/images/pet_care_grooming_1796172770162.jpg'],
              display_order: 2,
              active: true,
            },
            {
              id: 'showcase-hidden',
              title: 'Hidden Showcase Card',
              cta_label: 'Hidden',
              destination_url: '/shop',
              theme: 'amber',
              dome_side: 'left',
              images: ['/src/assets/images/pet_toys_accessories_1796172769133.jpg'],
              display_order: 3,
              active: false,
            },
          ]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Bird & Small Pet Gear/i })).toHaveAttribute(
      'href',
      '/shop?type=accessory',
    );
    expect(screen.getByRole('link', { name: /Safe Fallback Card/i })).toHaveAttribute(
      'href',
      '/shop',
    );
    expect(screen.queryByText('Hidden Showcase Card')).not.toBeInTheDocument();
  });

  it('allows creating and customizing Home Showcase Cards in AdminShowcaseCardsPanel', async () => {
    const onSaveCard = vi.fn().mockResolvedValue(undefined);
    const onRefreshCatalog = vi.fn();
    const onNotify = vi.fn();

    render(
      <AdminShowcaseCardsPanel
        showcaseCards={SEED_SHOWCASE_CARDS}
        categories={SEED_CATEGORIES}
        products={SEED_PRODUCTS}
        onRefreshCatalog={onRefreshCatalog}
        onNotify={onNotify}
        onSaveCard={onSaveCard}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Card Title/i), {
      target: { value: 'Dental & Coat Care' },
    });
    fireEvent.change(screen.getByLabelText(/Top Highlight Tags/i), {
      target: { value: 'Chews · Shampoos · Balms' },
    });
    fireEvent.change(screen.getByLabelText(/CTA Button Text/i), {
      target: { value: 'Shop Wellness' },
    });
    fireEvent.change(screen.getByLabelText(/Destination Link/i), {
      target: { value: '/shop?category=cat-hygiene' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Forest/i }));
    fireEvent.click(screen.getByRole('button', { name: /Right Curve/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add Showcase Card to Home/i }));
    });

    expect(onSaveCard).toHaveBeenCalledTimes(1);
    const [savedCard, isNew] = onSaveCard.mock.calls[0];
    expect(isNew).toBe(true);
    expect(savedCard.title).toBe('Dental & Coat Care');
    expect(savedCard.subtitle).toBe('Chews · Shampoos · Balms');
    expect(savedCard.cta_label).toBe('Shop Wellness');
    expect(savedCard.destination_url).toBe('/shop?category=cat-hygiene');
    expect(savedCard.theme).toBe('forest');
    expect(savedCard.dome_side).toBe('right');
    expect(savedCard.images.length).toBeGreaterThanOrEqual(1);
    expect(onRefreshCatalog).toHaveBeenCalledTimes(1);
  });

  it('displays full customer, address, itemization, and totals in AdminOrdersPanel Order Details', () => {
    const sampleOrder = {
      id: 'ord_full_001',
      order_number: 'PD-88421',
      user_id: 'usr_123',
      idempotency_key: 'idem_88421',
      items: [
        {
          product_id: 'prod-verdant-salmon-dog',
          variant_id: 'v-6kg',
          variant_label: '6 kg Bag',
          sku: 'PD-DF-101-6K',
          name: 'Wild Salmon & Sweet Potato Adult Dog Formula',
          image: SEED_PRODUCTS[0].images[0],
          unit_price: 185,
          quantity: 2,
          prescription_required: false,
        },
      ],
      customer_snapshot: {
        name: 'Amina Al Hashimi',
        email: 'amina@example.ae',
        phone: '+971 50 741 8892',
      },
      shipping_address_snapshot: {
        label: 'Villa',
        full_name: 'Amina Al Hashimi',
        phone: '+971 50 741 8892',
        country: 'United Arab Emirates',
        emirate: 'Dubai',
        city: 'Dubai',
        area: 'Jumeirah 2',
        street: 'Street 14B',
        building: 'Villa 22',
        apartment: 'Ground',
        delivery_instructions: 'Ring bell at main gate',
        lat: 25.1972,
        lng: 55.2444,
      },
      delivery_method: 'same_day' as const,
      payment_method: 'cod' as const,
      subtotal: 370,
      discount: 20,
      coupon_code: 'PETDROP10',
      shipping_fee: 0,
      tax: 17.5,
      total: 367.5,
      currency: 'AED',
      payment_status: 'Pending' as const,
      order_status: 'Confirmed' as const,
      prescription_status: 'Not Required' as const,
      server_signature: 'sig_abc123def4567890',
      timeline: [
        {
          status: 'Confirmed',
          note: 'Order placed via Cash on Delivery.',
          timestamp: '2026-12-04T12:00:00.000Z',
          actor: 'customer',
        },
      ],
      created_at: '2026-12-04T12:00:00.000Z',
    };

    render(
      <AdminOrdersPanel
        orders={[sampleOrder]}
        adminEmail="naeemkk10000@gmail.com"
        onRefreshOrders={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // Table shows full summary rather than only Order ID
    expect(screen.getByText('Amina Al Hashimi')).toBeInTheDocument();
    expect(screen.getByText('+971 50 741 8892')).toBeInTheDocument();
    expect(screen.getByText(/Dubai · Dubai/i)).toBeInTheDocument();
    expect(screen.getByText(/2× Wild Salmon/i)).toBeInTheDocument();

    // Open full Order Details dialog
    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/PD-88421/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Villa 22, Street 14B, Jumeirah 2/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Ring bell at main gate/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/PD-DF-101-6K/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/PETDROP10/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/AED 367\.50/)).toBeInTheDocument();
    expect(
      within(dialog).getByRole('link', { name: /Open Pinned Map Coordinates/i }),
    ).toHaveAttribute('href', 'https://www.google.com/maps?q=25.1972%2C55.2444');
  });

  it('configures horizontal scroll with 2 compact cards per row on mobile screens in HomePage and ShopPage', () => {
    const { unmount } = renderWithProviders(<HomePage />);

    const bestSellersTrack = screen.getByTestId('best-sellers-track');
    expect(bestSellersTrack.className).toContain('overflow-x-auto');
    expect(bestSellersTrack.className).toContain('snap-x');
    const firstHomeCardSlot = bestSellersTrack.firstElementChild as HTMLElement;
    expect(firstHomeCardSlot.className).toContain('w-[calc((100%-12px)/2)]');

    const bundlesTrack = screen.getByTestId('starter-bundles-track');
    expect(bundlesTrack.className).toContain('overflow-x-auto');
    expect((bundlesTrack.firstElementChild as HTMLElement).className).toContain(
      'w-[calc((100%-12px)/2)]',
    );
    unmount();

    renderWithProviders(<ShopPage />);
    const shopTrack = screen.getByTestId('shop-products-track');
    expect(shopTrack.className).toContain('overflow-x-auto');
    expect(shopTrack.className).toContain('snap-x');
    expect((shopTrack.firstElementChild as HTMLElement).className).toContain(
      'w-[calc((100%-12px)/2)]',
    );
  });

  it('allows adding, editing, hiding, and validating links in AdminHomeSectionsPanel', async () => {
    const onSaveBanner = vi.fn().mockResolvedValue(undefined);
    const onDeleteBanner = vi.fn().mockResolvedValue(undefined);
    const onRefreshCatalog = vi.fn();
    const onNotify = vi.fn();

    render(
      <AdminHomeSectionsPanel
        banners={SEED_BANNERS}
        categories={SEED_CATEGORIES}
        products={SEED_PRODUCTS}
        onRefreshCatalog={onRefreshCatalog}
        onNotify={onNotify}
        onSaveBanner={onSaveBanner}
        onDeleteBanner={onDeleteBanner}
      />,
    );

    // Filter to Pet Care Tips and add a new UAE tip
    fireEvent.click(screen.getByRole('tab', { name: /Pet Care Tips \(UAE\)/i }));
    fireEvent.change(screen.getByLabelText(/Headline \/ Title/i), {
      target: { value: 'Travel Ready Carriers for UAE Flights' },
    });
    fireEvent.change(screen.getByLabelText(/Destination URL/i), {
      target: { value: 'javascript:alert(1)' },
    });

    const submitBtn = screen
      .getAllByRole('button', { name: /Add to Pet Care Tips/i })
      .find((btn) => btn.getAttribute('type') === 'submit')!;

    await act(async () => {
      fireEvent.click(submitBtn);
    });
    expect(onSaveBanner).not.toHaveBeenCalled();
    expect(onNotify).toHaveBeenCalledWith(
      expect.stringMatching(/Destination link must start with/i),
      'error',
    );

    fireEvent.change(screen.getByLabelText(/Destination URL/i), {
      target: { value: '/care?topic=travel' },
    });
    await act(async () => {
      fireEvent.click(submitBtn);
    });
    expect(onSaveBanner).toHaveBeenCalledTimes(1);
    const [savedTip, isNewTip] = onSaveBanner.mock.calls[0];
    expect(isNewTip).toBe(true);
    expect(savedTip.placement).toBe('pet_care_tip');
    expect(savedTip.headline).toBe('Travel Ready Carriers for UAE Flights');
    expect(savedTip.destination_url).toBe('/care?topic=travel');

    // Toggle Hide on Weekly Deals
    fireEvent.click(screen.getByRole('tab', { name: /Weekly Deals/i }));
    const visibleButtons = screen.getAllByRole('button', { name: /^Visible$/i });
    await act(async () => {
      fireEvent.click(visibleButtons[0]);
    });
    expect(onSaveBanner).toHaveBeenCalledTimes(2);
    expect(onSaveBanner.mock.calls[1][0].placement).toBe('weekly_deals');
    expect(onSaveBanner.mock.calls[1][0].active).toBe(false);
  });

  it('renders customized HomePage promo/tip sections and hides sections when disabled in Admin', () => {
    const makeQc = (customBanners: typeof SEED_BANNERS) => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      qc.setQueryData(['storefront-catalog', false], {
        products: SEED_PRODUCTS,
        categories: SEED_CATEGORIES,
        brands: SEED_BRANDS,
        starterBundles: SEED_STARTER_BUNDLES,
        showcaseCards: SEED_SHOWCASE_CARDS,
        banners: customBanners,
        settings: DEFAULT_STORE_SETTINGS,
        reviews: SEED_REVIEWS,
        isFirestoreSeeded: true,
      });
      return qc;
    };

    // 1. Custom edited & added cards show up
    const customQc = makeQc([
      {
        id: 'banner-weekly-deals-custom',
        placement: 'weekly_deals',
        headline: 'Ramadan Weekend Deals – Up to 40% off',
        cta_label: 'Claim Weekend Offers',
        destination_url: '/shop?offers=true',
        display_order: 1,
        secondary_cta_enabled: true,
        active: true,
      },
      {
        id: 'banner-subscribe-save-custom',
        placement: 'subscribe_save',
        headline: 'AutoShip & Save 15%',
        description: 'scheduled monthly nutrition',
        cta_label: 'Manage AutoShip',
        destination_url: '/shop?type=food',
        display_order: 2,
        active: true,
      },
      {
        id: 'banner-promo-custom',
        placement: 'homepage_promo',
        headline: 'Specialist UAE Vet Pharmacy & Telehealth',
        description: 'Same-day cold-chain delivery across all Emirates.',
        cta_label: 'Open Vet Hub',
        destination_url: '/care',
        display_order: 1,
        secondary_cta_enabled: false,
        active: true,
      },
      {
        id: 'tip-custom-1',
        placement: 'pet_care_tip',
        headline: 'UAE Tick Season Prevention Checklist',
        cta_label: 'Read Guide',
        destination_url: '/care',
        display_order: 1,
        active: true,
      },
    ]);

    const { unmount } = render(
      <QueryClientProvider client={customQc}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Ramadan Weekend Deals – Up to 40% off')).toBeInTheDocument();
    expect(screen.getByText('AutoShip & Save 15%')).toBeInTheDocument();
    expect(screen.getByText('Specialist UAE Vet Pharmacy & Telehealth')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ask a Vet on WhatsApp/i })).not.toBeInTheDocument();
    expect(screen.getByText('UAE Tick Season Prevention Checklist')).toBeInTheDocument();
    unmount();

    // 2. Hidden sections stay hidden cleanly without fallback hardcoding
    const hiddenQc = makeQc(
      SEED_BANNERS.map((b) =>
        b.placement === 'announcement' ? b : { ...b, active: false },
      ),
    );

    render(
      <QueryClientProvider client={hiddenQc}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    expect(screen.queryByLabelText(/Weekly Deals and Subscriptions/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Weekly Deals – Up to 30% off/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/on recurring food orders/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Clinical Pet Wellness & Prescription Care/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Pet Care Tips for the UAE/i)).not.toBeInTheDocument();
    // Track Your Order remains available even when Clinical Pet Wellness banner is hidden
    expect(screen.getByRole('heading', { name: /Track Your Order/i })).toBeInTheDocument();
  });

  it('groups /shop?pet=dog into separate ordered category lists with Dog Food first and Dog Medicines second', () => {
    const adminDefaultTypedMedicine = {
      ...SEED_PRODUCTS[0],
      id: 'prod-dog-otc-dewormer',
      name: 'Gentle Herbal Dewormer Drops',
      slug: 'gentle-herbal-dewormer-drops',
      sku: 'PD-DOG-OTC-1',
      pet_type: 'dog' as const,
      product_type: 'food' as const,
      prescription_required: false,
      category_id: 'cat-medicines',
      category_ids: ['cat-medicines'],
    };

    const customCatProduct = {
      ...SEED_PRODUCTS[0],
      id: 'prod-dog-travel-crate',
      name: 'IATA Airline Cabin Dog Carrier',
      slug: 'iata-airline-dog-carrier',
      sku: 'PD-CRATE-1',
      pet_type: 'dog' as const,
      product_type: 'accessory' as const,
      prescription_required: false,
      category_id: 'cat-custom-travel',
      category_ids: ['cat-custom-travel'],
    };

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(['storefront-catalog', false], {
      products: [...SEED_PRODUCTS, adminDefaultTypedMedicine, customCatProduct],
      categories: [
        ...SEED_CATEGORIES,
        {
          id: 'cat-custom-travel',
          name: 'Travel Gear',
          slug: 'travel-gear',
          description: 'Airline carriers and travel bowls.',
          image: SEED_CATEGORIES[0].image,
          display_order: 11,
          active: true,
        },
      ],
      brands: SEED_BRANDS,
      starterBundles: SEED_STARTER_BUNDLES,
      showcaseCards: SEED_SHOWCASE_CARDS,
      banners: SEED_BANNERS,
      settings: DEFAULT_STORE_SETTINGS,
      reviews: SEED_REVIEWS,
      isFirestoreSeeded: true,
    });

    render(
      <QueryClientProvider client={qc}>
        <StoreProvider>
          <MemoryRouter initialEntries={['/shop?pet=dog']}>
            <ShopPage />
          </MemoryRouter>
        </StoreProvider>
      </QueryClientProvider>,
    );

    const groupedContainer = screen.getByTestId('shop-grouped-sections');
    const sections = Array.from(groupedContainer.querySelectorAll('section'));
    const headings = sections.map((sec) => sec.querySelector('h2')?.textContent || '');

    expect(headings[0]).toBe('Dog Food');
    expect(headings[1]).toBe('Dog Medicines');
    expect(headings.indexOf('Dog Supplements')).toBeGreaterThan(headings.indexOf('Dog Medicines'));
    expect(headings.indexOf('Dog Accessories')).toBeGreaterThan(headings.indexOf('Dog Medicines'));
    expect(headings[headings.length - 1]).toBe('Dog Travel Gear');

    // First section shows food items; category-mapped medicine goes to Dog Medicines instead of Dog Food
    expect(
      within(sections[0]).getByText(/Wild Salmon & Sweet Potato Adult Dog Formula/i),
    ).toBeInTheDocument();
    expect(
      within(sections[0]).queryByText(/Gentle Herbal Dewormer Drops/i),
    ).not.toBeInTheDocument();
    expect(
      within(sections[1]).getByText(/Broad-Spectrum Ectoparasite Chewable Tablets/i),
    ).toBeInTheDocument();
    expect(
      within(sections[1]).getByText(/Gentle Herbal Dewormer Drops/i),
    ).toBeInTheDocument();
    expect(
      within(sections[sections.length - 1]).getByText(/IATA Airline Cabin Dog Carrier/i),
    ).toBeInTheDocument();

    // Mobile 2-per-row horizontal scroll preserved on grouped tracks
    const foodTrack = within(sections[0]).getByTestId('shop-products-track');
    expect(foodTrack.className).toContain('overflow-x-auto');
    expect((foodTrack.firstElementChild as HTMLElement).className).toContain(
      'w-[calc((100%-12px)/2)]',
    );

    // Quick section pill filters to Medicines (including category-mapped item) and back chip restores all sections
    expect(within(groupedContainer).getByText('All Categories')).toBeInTheDocument();
    fireEvent.click(within(groupedContainer).getByRole('button', { name: /^Medicines \(/i }));
    expect(screen.queryByTestId('shop-grouped-sections')).not.toBeInTheDocument();
    expect(screen.getByText(/Gentle Herbal Dewormer Drops/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /← All Dog Categories/i }));
    expect(screen.getByTestId('shop-grouped-sections')).toBeInTheDocument();
  });

  it('renders big Showcase-style Shop by Category cards stacked one by one vertically on HomePage', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    qc.setQueryData(['storefront-catalog', false], {
      products: SEED_PRODUCTS,
      categories: [
        ...SEED_CATEGORIES.slice(0, 2),
        {
          id: 'cat-custom-bird',
          name: 'Bird & Avian Care',
          slug: 'bird-avian-care',
          description: 'Seeds and perches.',
          image: SEED_CATEGORIES[0].image,
          display_order: 3,
          active: true,
          card_subtitle: 'Seeds · Perches · Cages',
          card_cta_label: 'Explore Birds',
          card_theme: 'sage' as const,
        },
      ],
      brands: SEED_BRANDS,
      starterBundles: SEED_STARTER_BUNDLES,
      showcaseCards: SEED_SHOWCASE_CARDS,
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

    expect(screen.queryByTestId('shop-by-category-track')).not.toBeInTheDocument();

    const catList = screen.getByTestId('shop-by-category-list');
    expect(catList.className).toContain('grid-cols-1');
    expect(catList.className).not.toContain('overflow-x-auto');

    const firstLink = within(catList).getByRole('link', { name: /Dog Food/i });
    expect(firstLink.className).toContain('min-h-[224px]');
    expect(firstLink).toHaveAttribute('href', '/shop?category=cat-dog-food');
    expect(within(firstLink).getAllByRole('img').length).toBeGreaterThanOrEqual(2);

    const customCard = within(catList).getByRole('link', { name: /Bird & Avian Care/i });
    expect(within(customCard).getByText('Seeds · Perches · Cages')).toBeInTheDocument();
    expect(within(customCard).getByText('Explore Birds')).toBeInTheDocument();

    const showcaseList = screen.getByTestId('showcase-cards-list');
    expect(showcaseList.className).toContain('grid-cols-1');
    expect(within(showcaseList).getByRole('link', { name: /Dog Accessories/i }).className).toContain(
      'min-h-[224px]',
    );
  });

  it('allows creating and customizing Shop by Category card appearance in AdminCategoriesPanel', async () => {
    const onSaveCategory = vi.fn().mockResolvedValue(undefined);
    const onDeleteCategory = vi.fn().mockResolvedValue(undefined);
    const onRefreshCatalog = vi.fn();
    const onNotify = vi.fn();

    render(
      <AdminCategoriesPanel
        categories={SEED_CATEGORIES}
        products={SEED_PRODUCTS}
        onRefreshCatalog={onRefreshCatalog}
        onNotify={onNotify}
        onSaveCategory={onSaveCategory}
        onDeleteCategory={onDeleteCategory}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Category Name \*/i), {
      target: { value: 'Bird Nutrition' },
    });
    fireEvent.change(screen.getByLabelText(/Card Highlight Tags/i), {
      target: { value: 'Organic Seeds · Millet' },
    });
    fireEvent.change(screen.getByLabelText(/Card CTA Button Label/i), {
      target: { value: 'Explore Birds' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Terracotta$/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Add Category/i }));
    });

    expect(onSaveCategory).toHaveBeenCalledTimes(1);
    const [createdCat, isNew] = onSaveCategory.mock.calls[0];
    expect(isNew).toBe(true);
    expect(createdCat.name).toBe('Bird Nutrition');
    expect(createdCat.card_subtitle).toBe('Organic Seeds · Millet');
    expect(createdCat.card_cta_label).toBe('Explore Birds');
    expect(createdCat.card_theme).toBe('sand');
    expect(onRefreshCatalog).toHaveBeenCalledTimes(1);

    // Customize existing category via modal
    const customizeButtons = screen.getAllByRole('button', { name: /^Customize$/i });
    fireEvent.click(customizeButtons[0]);
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Card Highlight Tags/i), {
      target: { value: 'Grain-Free · UAE Vet Pick' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Forest$/i }));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Changes/i }));
    });

    expect(onSaveCategory).toHaveBeenCalledTimes(2);
    const [updatedCat, updatedIsNew] = onSaveCategory.mock.calls[1];
    expect(updatedIsNew).toBe(false);
    expect(updatedCat.card_subtitle).toBe('Grain-Free · UAE Vet Pick');
    expect(updatedCat.card_theme).toBe('forest');
  });

  it('auto-slides HomePage hero image train every 3 seconds across multiple slides and wraps seamlessly', () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<HomePage />);

      const train = screen.getByTestId('hero-image-train');
      const track = screen.getByTestId('hero-image-train-track');
      expect(train).toHaveAttribute('data-active-index', '0');
      expect(train).toHaveAttribute('data-slide-count', '3');
      expect(track.style.transform).toMatch(/translate3d\(-?0%/);

      // Should still stay on slide 0 at 2000ms (since default is 3 seconds)
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(train).toHaveAttribute('data-active-index', '0');

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(train).toHaveAttribute('data-active-index', '1');
      expect(track.style.transform).toContain('translate3d(-100%');

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(train).toHaveAttribute('data-active-index', '2');
      expect(track.style.transform).toContain('translate3d(-200%');

      // Slides onto cloned first carriage (300%), then silently resets to 0
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(train).toHaveAttribute('data-active-index', '0');

      act(() => {
        vi.advanceTimersByTime(800);
      });
      expect(track.style.transform).toMatch(/translate3d\(-?0%/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows adding, editing, deleting Hero Slider images and updating auto-scroll seconds in AdminHomeSectionsPanel', async () => {
    const onSaveBanner = vi.fn().mockResolvedValue(undefined);
    const onDeleteBanner = vi.fn().mockResolvedValue(undefined);
    const onSaveHeroScrollSeconds = vi.fn().mockResolvedValue(undefined);
    const onRefreshCatalog = vi.fn();
    const onNotify = vi.fn();

    render(
      <AdminHomeSectionsPanel
        banners={SEED_BANNERS}
        categories={SEED_CATEGORIES}
        products={SEED_PRODUCTS}
        onRefreshCatalog={onRefreshCatalog}
        onNotify={onNotify}
        onSaveBanner={onSaveBanner}
        onDeleteBanner={onDeleteBanner}
        lockedPlacement="hero_slide"
        heroScrollSeconds={3}
        onSaveHeroScrollSeconds={onSaveHeroScrollSeconds}
      />,
    );

    // 1. Update Hero auto-scroll timing to 4 seconds
    fireEvent.change(screen.getByLabelText(/Hero auto-scroll seconds/i), {
      target: { value: '4' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Timing/i }));
    });
    expect(onSaveHeroScrollSeconds).toHaveBeenCalledWith(4);

    // 2. Add new Hero image slide
    fireEvent.change(screen.getByLabelText(/Slide Name \(Admin Label\) \*/i), {
      target: { value: 'Weekend Beach Dog Hero' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Paste photo URL/i), {
      target: { value: 'https://cdn.example.com/hero-beach-dog.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Use URL$/i }));

    await act(async () => {
      const addButtons = screen.getAllByRole('button', { name: /Add to Hero Images/i });
      fireEvent.click(addButtons[addButtons.length - 1]);
    });

    expect(onSaveBanner).toHaveBeenCalledTimes(1);
    const [createdHero, isNew] = onSaveBanner.mock.calls[0];
    expect(isNew).toBe(true);
    expect(createdHero.placement).toBe('hero_slide');
    expect(createdHero.headline).toBe('Weekend Beach Dog Hero');
    expect(createdHero.image).toBe('https://cdn.example.com/hero-beach-dog.jpg');
    expect(onRefreshCatalog).toHaveBeenCalledTimes(1);

    // 3. Edit existing Hero slide image
    const editButtons = screen.getAllByRole('button', { name: /^Edit$/i });
    fireEvent.click(editButtons[0]);
    fireEvent.change(screen.getByPlaceholderText(/Paste photo URL/i), {
      target: { value: 'https://cdn.example.com/updated-hero-1.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Use URL$/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    });

    expect(onSaveBanner).toHaveBeenCalledTimes(2);
    const [updatedHero, updatedIsNew] = onSaveBanner.mock.calls[1];
    expect(updatedIsNew).toBe(false);
    expect(updatedHero.placement).toBe('hero_slide');
    expect(updatedHero.image).toBe('https://cdn.example.com/updated-hero-1.jpg');

    // 4. Delete existing Hero slide with confirmation modal
    const deleteButtons = screen.getAllByRole('button', { name: /^Delete$/i });
    fireEvent.click(deleteButtons[0]);
    const dialog = screen.getByRole('dialog');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Delete Item/i }));
    });
    expect(onDeleteBanner).toHaveBeenCalledTimes(1);
    expect(onDeleteBanner).toHaveBeenCalledWith('hero-slide-1');
  });

  it('keeps iOS Safari transform transition pre-armed on HeroImageTrainSlider on mount and after loop wrap', () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<HomePage />);
      const track = screen.getByTestId('hero-image-train-track');

      expect(track).toHaveAttribute('data-train-animated', 'true');
      expect(track.style.transitionProperty).toContain('transform');
      expect(track.style.transitionDuration).toBe('680ms');

      // Advance to cloned slide (3rd step at 9000ms) -> wraps silently, then re-arms before next move
      act(() => {
        vi.advanceTimersByTime(9000);
      });
      act(() => {
        vi.advanceTimersByTime(750);
      });
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(track.style.transitionProperty).toContain('transform');
      expect(track.style.transitionDuration).toBe('680ms');
    } finally {
      vi.useRealTimers();
    }
  });

  it('parses valid and invalid Max Express UAE HTML responses cleanly without raw HTML leakage', () => {
    expect(isValidTrackingNumber('5873378')).toBe(true);
    expect(isValidTrackingNumber('PD-1234_AE')).toBe(true);
    expect(isValidTrackingNumber('bad id <script>')).toBe(false);

    const sampleValidHtml = `
      <div class="tracking-panel">
        <div class="row bs-wizard">
          <div class="col-xs-3 bs-wizard-step complete"><div class="bs-wizard-stepnum">Submitted / Collected</div></div>
          <div class="col-xs-3 bs-wizard-step complete"><div class="bs-wizard-stepnum">Processing</div></div>
          <div class="col-xs-3 bs-wizard-step complete"><div class="bs-wizard-stepnum">In Transit</div></div>
          <div class="col-xs-3 bs-wizard-step complete"><div class="bs-wizard-stepnum">Delivered</div></div>
        </div>
        <div class="tracking-number">Tracking Number: 5873378</div>
        <table><thead><tr><th>From</th><th>To</th><th>Current Status</th><th>Current Activity</th></tr></thead><tbody><tr>
          <td><div class="from-location">Sharjah</div><div class="from-country">United Arab Emirates</div></td>
          <td><div class="from-location">Dubai</div><div class="from-country">United Arab Emirates</div></td>
          <td><strong>Delivered</strong></td>
          <td>Delivered On: <br> 05/12/2026 6:35 PM</td>
        </tr></tbody></table>
        <table class="status-table">
          <tr><th>Date</th><th>Location</th><th>Activity</th></tr>
          <tr>
            <td>05 Dec 2026 <div class="second-line">06:35 PM</div></td>
            <td>Dubai&nbsp;</td>
            <td>Delivered, Received By SSF </td>
          </tr>
          <tr>
            <td>05 Dec 2026 <div class="second-line">03:39 PM</div></td>
            <td>Dubai Office&nbsp;</td>
            <td>Check-in process done at Dubai Office</td>
          </tr>
        </table>
      </div>
    `;

    const parsed = parseMaxExTrackingHtml(sampleValidHtml, '5873378');
    expect(parsed.found).toBe(true);
    expect(parsed.trackingNumber).toBe('5873378');
    expect(parsed.steps).toHaveLength(4);
    expect(parsed.steps[3]).toEqual({ label: 'Delivered', status: 'complete' });
    expect(parsed.summary).toEqual({
      fromLocation: 'Sharjah',
      fromCountry: 'United Arab Emirates',
      toLocation: 'Dubai',
      toCountry: 'United Arab Emirates',
      currentStatus: 'Delivered',
      currentActivity: 'Delivered On: 05/12/2026 6:35 PM',
    });
    expect(parsed.history).toEqual([
      {
        date: '05 Dec 2026',
        time: '06:35 PM',
        location: 'Dubai',
        activity: 'Delivered, Received By SSF',
      },
      {
        date: '05 Dec 2026',
        time: '03:39 PM',
        location: 'Dubai Office',
        activity: 'Check-in process done at Dubai Office',
      },
    ]);

    const invalidHtml = `<div class="tracking-panel"><div class="alert alert-danger">Invalid airwaybill or booking number</div></div>`;
    const notFound = parseMaxExTrackingHtml(invalidHtml, '9999999');
    expect(notFound.found).toBe(false);
    expect(notFound.message).toBe('Invalid airwaybill or booking number');
    expect(notFound.history).toHaveLength(0);
  });

  it('fetches and displays live Max Express delivery details in DeliveryTrackingCard and allows saving tracking ID in AdminOrdersPanel', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          found: true,
          courier: 'Max Express Courier Services LLC',
          courierUrl: 'https://maxexuae.com/tracking/',
          trackingNumber: '5873378',
          steps: [
            { label: 'Submitted / Collected', status: 'complete' },
            { label: 'Processing', status: 'complete' },
            { label: 'In Transit', status: 'complete' },
            { label: 'Delivered', status: 'complete' },
          ],
          summary: {
            fromLocation: 'Sharjah',
            fromCountry: 'United Arab Emirates',
            toLocation: 'Dubai',
            toCountry: 'United Arab Emirates',
            currentStatus: 'Delivered',
            currentActivity: 'Delivered On: 05/12/2026 6:35 PM',
          },
          history: [
            {
              date: '05 Dec 2026',
              time: '06:35 PM',
              location: 'Dubai',
              activity: 'Delivered, Received By SSF',
            },
          ],
          fetchedAt: '2026-12-05T18:40:00.000Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    try {
      const { unmount } = render(<DeliveryTrackingCard />);
      fireEvent.change(screen.getByLabelText(/Max Express Tracking Number/i), {
        target: { value: '5873378' },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Track Now/i }));
      });

      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/v1/tracking/maxex/',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ tracking_number: '5873378' }),
        }),
      );
      expect(screen.getByText(/Tracking Number: 5873378/i)).toBeInTheDocument();
      expect(screen.getByText('Sharjah')).toBeInTheDocument();
      expect(screen.getByText('Delivered, Received By SSF')).toBeInTheDocument();
      unmount();
    } finally {
      fetchSpy.mockRestore();
    }

    const onUpdateTracking = vi.fn().mockResolvedValue(undefined);
    const onRefreshOrders = vi.fn().mockResolvedValue(undefined);
    const sampleOrder = {
      id: 'ord_track_001',
      order_number: 'PD-90123',
      user_id: 'usr_901',
      idempotency_key: 'idem_90123',
      items: [
        {
          product_id: 'prod-1',
          sku: 'SKU-1',
          name: 'Pet Nutrition Formula',
          image: SEED_PRODUCTS[0].images[0],
          unit_price: 120,
          quantity: 1,
          prescription_required: false,
        },
      ],
      customer_snapshot: { name: 'Zaid Al Mansoori', email: 'zaid@example.ae', phone: '+971 50 111 2233' },
      shipping_address_snapshot: {
        full_name: 'Zaid Al Mansoori',
        phone: '+971 50 111 2233',
        country: 'United Arab Emirates',
        emirate: 'Dubai',
        city: 'Dubai',
        street: 'Al Wasl Rd',
      },
      delivery_method: 'express' as const,
      payment_method: 'cod' as const,
      subtotal: 120,
      discount: 0,
      shipping_fee: 15,
      tax: 6,
      total: 141,
      currency: 'AED',
      payment_status: 'Pending' as const,
      order_status: 'Shipped' as const,
      prescription_status: 'Not Required' as const,
      server_signature: 'sig_901234567890abcd',
      timeline: [],
      created_at: '2026-12-05T10:00:00.000Z',
    };

    render(
      <AdminOrdersPanel
        orders={[sampleOrder]}
        adminEmail="naeemkk10000@gmail.com"
        onRefreshOrders={onRefreshOrders}
        onNotify={vi.fn()}
        onUpdateTracking={onUpdateTracking}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /View Details/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Max Express Tracking ID/i), {
      target: { value: '5873378' },
    });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Tracking ID/i }));
    });

    expect(onUpdateTracking).toHaveBeenCalledWith(
      sampleOrder,
      '5873378',
      'Max Express UAE',
      'naeemkk10000@gmail.com',
    );
    expect(onRefreshOrders).toHaveBeenCalledTimes(1);
  });

  it('renders inventory analytics charts, KPIs, filters, custom adjustment modal, and bulk low-stock restock in AdminInventoryPanel', async () => {
    const onAdjustStock = vi.fn().mockResolvedValue(undefined);
    const onBulkRestock = vi.fn().mockResolvedValue(undefined);
    const onRefreshAll = vi.fn().mockResolvedValue(undefined);
    const onNotify = vi.fn();

    const sampleProducts = [
      { ...SEED_PRODUCTS[0], id: 'inv-prod-1', name: 'Salmon Dog Food', sku: 'PD-LOW-1', price: 100, stock: 5 },
      { ...SEED_PRODUCTS[1], id: 'inv-prod-2', name: 'Cat Treats', sku: 'PD-OUT-2', price: 40, stock: 0 },
      { ...SEED_PRODUCTS[2], id: 'inv-prod-3', name: 'Joint Support', sku: 'PD-OK-3', price: 150, stock: 40 },
    ];

    render(
      <AdminInventoryPanel
        products={sampleProducts}
        categories={SEED_CATEGORIES}
        inventory={[
          {
            id: 'inv-prod-1',
            product_id: 'inv-prod-1',
            sku: 'PD-LOW-1',
            quantity_on_hand: 5,
            reserved_quantity: 1,
            reorder_threshold: 10,
            supplier_name: 'Al Quoz Pet Supply',
          },
        ]}
        movements={[
          {
            id: 'mov_1',
            product_id: 'inv-prod-3',
            sku: 'PD-OK-3',
            delta: 20,
            reason: 'restock',
            actor_uid: 'admin_1',
            note: 'Dubai warehouse restock',
            created_at: '2026-12-05T10:00:00.000Z',
          },
        ]}
        actorUid="admin_1"
        formatPrice={(v) => `AED ${v.toFixed(2)}`}
        onRefreshAll={onRefreshAll}
        onNotify={onNotify}
        onAdjustStock={onAdjustStock}
        onBulkRestock={onBulkRestock}
      />,
    );

    // 1. KPI summary & chart sections render
    const panel = screen.getByTestId('admin-inventory-panel');
    expect(within(panel).getByText('45')).toBeInTheDocument();
    expect(within(panel).getByText('AED 6500.00')).toBeInTheDocument();
    expect(within(panel).getByText('2 SKUs')).toBeInTheDocument();
    expect(screen.getByTestId('inventory-category-chart')).toBeInTheDocument();
    expect(screen.getByTestId('inventory-health-chart')).toBeInTheDocument();
    expect(screen.getByTestId('inventory-coverage-chart')).toBeInTheDocument();
    expect(screen.getByTestId('inventory-movements-chart')).toBeInTheDocument();

    // 2. Toggle category chart view & filter by Out of Stock
    fireEvent.click(screen.getByRole('button', { name: 'Value (AED)' }));
    fireEvent.click(screen.getByRole('button', { name: /Out of Stock \(1\)/i }));
    const stockTable = screen.getByTestId('inventory-stock-table');
    expect(within(stockTable).getByText('PD-OUT-2')).toBeInTheDocument();
    expect(within(stockTable).queryByText('PD-OK-3')).not.toBeInTheDocument();

    // Reset filter to All SKUs
    fireEvent.click(screen.getByRole('button', { name: /All SKUs \(3\)/i }));

    // 3. Open custom Adjust Stock modal and change threshold + supplier
    const adjustButtons = screen.getAllByRole('button', { name: /^Adjust$/i });
    fireEvent.click(adjustButtons[0]);
    const adjustDialog = screen.getByRole('dialog');
    fireEvent.change(within(adjustDialog).getByLabelText(/Quantity \(Units\)/i), {
      target: { value: '12' },
    });
    fireEvent.change(within(adjustDialog).getByLabelText(/Low-Stock Alert Threshold/i), {
      target: { value: '15' },
    });
    fireEvent.change(within(adjustDialog).getByLabelText(/Supplier Name/i), {
      target: { value: 'Emirates Vet Imports' },
    });
    await act(async () => {
      fireEvent.click(within(adjustDialog).getByRole('button', { name: /Save Stock Update/i }));
    });
    expect(onAdjustStock).toHaveBeenCalledWith(
      'inv-prod-2',
      'PD-OUT-2',
      12,
      12,
      'restock',
      'admin_1',
      'Restocked +12 units',
      { reorderThreshold: 15, reservedQuantity: 0, supplierName: 'Emirates Vet Imports' },
    );

    // 4. Bulk Restock Low Stock
    fireEvent.click(screen.getByRole('button', { name: /Restock Low Stock \(2\)/i }));
    const bulkDialog = screen.getByRole('dialog');
    fireEvent.change(within(bulkDialog).getByLabelText(/Units to Add per Low-Stock SKU/i), {
      target: { value: '20' },
    });
    await act(async () => {
      fireEvent.click(within(bulkDialog).getByRole('button', { name: /Apply \+20 Units/i }));
    });
    expect(onBulkRestock).toHaveBeenCalledTimes(1);
    expect(onBulkRestock.mock.calls[0][0]).toHaveLength(2);
    expect(onBulkRestock.mock.calls[0][0][0].addUnits).toBe(20);
  });
});

