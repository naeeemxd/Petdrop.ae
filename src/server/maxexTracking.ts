export interface MaxExTrackingStep {
  label: string;
  status: 'complete' | 'active' | 'pending';
}

export interface MaxExTrackingHistoryEntry {
  date: string;
  time: string;
  location: string;
  activity: string;
}

export interface MaxExTrackingSummary {
  fromLocation: string;
  fromCountry: string;
  toLocation: string;
  toCountry: string;
  currentStatus: string;
  currentActivity: string;
}

export interface MaxExTrackingResult {
  found: boolean;
  courier: string;
  courierUrl: string;
  trackingNumber: string;
  message?: string;
  steps: MaxExTrackingStep[];
  summary?: MaxExTrackingSummary;
  history: MaxExTrackingHistoryEntry[];
  fetchedAt: string;
}

export interface OrderTrackingResult {
  found: boolean;
  status: 'waiting_for_dispatch' | 'dispatched' | 'cancelled' | 'invalid';
  orderNumber: string;
  orderStatus?: string;
  courier?: string;
  courierUrl?: string;
  message?: string;
  steps: MaxExTrackingStep[];
  summary?: MaxExTrackingSummary;
  history: MaxExTrackingHistoryEntry[];
  fetchedAt: string;
}

const MAXEX_TRACKING_URL = 'https://maxexuae.com/tracking/';
const TRACKING_ID_REGEX = /^[A-Za-z0-9_-]{3,40}$/;
const ORDER_ID_REGEX = /^PD-[A-Za-z0-9_-]{2,36}$/i;

export function normalizeTrackingNumber(raw: string): string {
  return String(raw || '').trim();
}

export function isValidTrackingNumber(raw: string): boolean {
  return TRACKING_ID_REGEX.test(normalizeTrackingNumber(raw));
}

export function normalizeOrderId(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

export function isValidOrderId(raw: string): boolean {
  return ORDER_ID_REGEX.test(normalizeOrderId(raw));
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function cleanHtmlText(fragment: string): string {
  const withBreaks = fragment
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(div|p|li|tr)>/gi, ' ');
  const stripped = withBreaks.replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(stripped).replace(/\s+/g, ' ').trim();
}

export function parseMaxExTrackingHtml(
  html: string,
  requestedTrackingNumber: string,
): MaxExTrackingResult {
  const cleanRequested = normalizeTrackingNumber(requestedTrackingNumber);
  const fetchedAt = new Date().toISOString();

  // Extract tracking-panel section when available so page chrome doesn't interfere
  const panelIdx = html.indexOf('tracking-panel');
  const panelSlice =
    panelIdx >= 0
      ? html.slice(Math.max(0, panelIdx - 20), Math.min(html.length, panelIdx + 30_000))
      : html;

  // Check for explicit courier error banner
  const alertMatch = panelSlice.match(
    /<div[^>]*class=["'][^"']*alert-danger[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  if (alertMatch) {
    const msg = cleanHtmlText(alertMatch[1]) || 'Invalid airwaybill or booking number';
    return {
      found: false,
      courier: 'Max Express Courier Services LLC',
      courierUrl: MAXEX_TRACKING_URL,
      trackingNumber: cleanRequested,
      message: msg,
      steps: [],
      history: [],
      fetchedAt,
    };
  }

  // Extract displayed tracking number if present
  const trackingNumMatch = panelSlice.match(
    /<div[^>]*class=["'][^"']*tracking-number[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  const parsedNumber = trackingNumMatch
    ? cleanHtmlText(trackingNumMatch[1]).replace(/^Tracking Number:\s*/i, '').trim()
    : cleanRequested;

  // Extract 4-stage wizard progress steps
  const steps: MaxExTrackingStep[] = [];
  const stepRegex =
    /<div[^>]*class=["']([^"']*bs-wizard-step[^"']*)["'][^>]*>[\s\S]*?<div[^>]*class=["'][^"']*bs-wizard-stepnum[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  let stepMatch: RegExpExecArray | null;
  while ((stepMatch = stepRegex.exec(panelSlice)) !== null) {
    const classList = stepMatch[1].toLowerCase();
    const label = cleanHtmlText(stepMatch[2]);
    if (!label) continue;
    const status: MaxExTrackingStep['status'] = /\bcomplete\b/.test(classList)
      ? 'complete'
      : /\bactive\b/.test(classList)
        ? 'active'
        : 'pending';
    steps.push({ label, status });
  }

  // Extract Shipment Summary table (the table preceding <table ... class="status-table">)
  let summary: MaxExTrackingSummary | undefined;
  const statusTableStart = panelSlice.search(/<table[^>]*class=["'][^"']*status-table[^"']*["']/i);
  const beforeStatusTable =
    statusTableStart >= 0 ? panelSlice.slice(0, statusTableStart) : panelSlice;

  const summaryTableMatch = beforeStatusTable.match(
    /<table>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>[\s\S]*?<\/table>/i,
  );
  if (summaryTableMatch) {
    const tdMatches = Array.from(summaryTableMatch[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi));
    if (tdMatches.length >= 4) {
      const fromHtml = tdMatches[0][1];
      const toHtml = tdMatches[1][1];
      const statusHtml = tdMatches[2][1];
      const activityHtml = tdMatches[3][1];

      const extractLocCountry = (cellHtml: string) => {
        const locMatch = cellHtml.match(
          /<div[^>]*class=["'][^"']*from-location[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
        );
        const countryMatch = cellHtml.match(
          /<div[^>]*class=["'][^"']*from-country[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
        );
        return {
          location: locMatch ? cleanHtmlText(locMatch[1]) : cleanHtmlText(cellHtml),
          country: countryMatch ? cleanHtmlText(countryMatch[1]) : '',
        };
      };

      const fromParts = extractLocCountry(fromHtml);
      const toParts = extractLocCountry(toHtml);
      summary = {
        fromLocation: fromParts.location,
        fromCountry: fromParts.country,
        toLocation: toParts.location,
        toCountry: toParts.country,
        currentStatus: cleanHtmlText(statusHtml),
        currentActivity: cleanHtmlText(activityHtml),
      };
    }
  }

  // Extract shipment history rows from <table ... class="status-table">
  const history: MaxExTrackingHistoryEntry[] = [];
  const historyTableMatch = panelSlice.match(
    /<table[^>]*class=["'][^"']*status-table[^"']*["'][^>]*>([\s\S]*?)<\/table>/i,
  );
  if (historyTableMatch) {
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(historyTableMatch[1])) !== null) {
      const rowHtml = rowMatch[1];
      if (/<th\b/i.test(rowHtml)) continue;
      const cells = Array.from(rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi));
      if (cells.length < 3) continue;

      const dateCellHtml = cells[0][1];
      const timeMatch = dateCellHtml.match(
        /<div[^>]*class=["'][^"']*second-line[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
      );
      const time = timeMatch ? cleanHtmlText(timeMatch[1]) : '';
      const dateOnlyHtml = timeMatch
        ? dateCellHtml.replace(timeMatch[0], '')
        : dateCellHtml;
      const date = cleanHtmlText(dateOnlyHtml);
      const location = cleanHtmlText(cells[1][1]);
      const activity = cleanHtmlText(cells[2][1]);

      if (date || location || activity) {
        history.push({ date, time, location, activity });
      }
    }
  }

  const found = Boolean(summary || steps.length > 0 || history.length > 0);
  if (!found) {
    return {
      found: false,
      courier: 'Max Express Courier Services LLC',
      courierUrl: MAXEX_TRACKING_URL,
      trackingNumber: cleanRequested,
      message: 'No shipment record found for this tracking number.',
      steps: [],
      history: [],
      fetchedAt,
    };
  }

  return {
    found: true,
    courier: 'Max Express Courier Services LLC',
    courierUrl: MAXEX_TRACKING_URL,
    trackingNumber: parsedNumber || cleanRequested,
    steps,
    summary,
    history,
    fetchedAt,
  };
}

export async function lookupMaxExTracking(
  rawTrackingNumber: string,
): Promise<MaxExTrackingResult> {
  const trackingNumber = normalizeTrackingNumber(rawTrackingNumber);
  if (!isValidTrackingNumber(trackingNumber)) {
    throw new Error(
      'Enter a valid Max Express tracking number (3–40 letters, numbers, hyphens, or underscores).',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(MAXEX_TRACKING_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'PetDrop-UAE-Storefront/1.0',
      },
      body: new URLSearchParams({ trackno: trackingNumber }).toString(),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Max Express tracking portal returned HTTP ${res.status}.`);
    }

    const html = await res.text();
    return parseMaxExTrackingHtml(html, trackingNumber);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Max Express tracking lookup timed out. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
