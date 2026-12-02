import '@testing-library/jest-dom/vitest';
import { beforeAll, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { StoreProvider } from '../context/StoreContext';
import { HomePage } from '../pages/HomePage';
import { ShopPage } from '../pages/ShopPage';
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

  it('renders catalog items and filter sidebar on ShopPage', () => {
    renderWithProviders(<ShopPage />);
    expect(screen.getByText(/All Pet Essentials/i)).toBeInTheDocument();
    expect(screen.getByText(/Wild Salmon & Sweet Potato Adult Dog Formula/i)).toBeInTheDocument();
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

      const sitemapRes = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
      expect(sitemapRes.status).toBe(200);
      const sitemapXml = await sitemapRes.text();
      expect(sitemapXml).toContain('https://petdrop.ae/');
    } finally {
      server.close();
    }
  });
});

