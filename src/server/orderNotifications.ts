import nodemailer from 'nodemailer';

export interface OrderNotificationItem {
  name: string;
  variant_label?: string;
  sku?: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface OrderNotificationAddress {
  emirate?: string;
  city?: string;
  area?: string;
  street?: string;
  building?: string;
  apartment?: string;
  delivery_instructions?: string;
  lat?: number;
  lng?: number;
}

export interface OrderNotificationPayload {
  order_number?: string;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  delivery_method?: string;
  payment_method?: string;
  payment_status?: string;
  gateway_reference?: string;
  card_scheme?: string;
  card_pan?: string;
  shipping_address?: OrderNotificationAddress;
  items?: OrderNotificationItem[];
  subtotal?: number;
  discount?: number;
  coupon_code?: string;
  shipping_fee?: number;
  tax?: number;
  total?: number;
  currency?: string;
  requires_prescription?: boolean;
  prescription_id?: string;
}

export interface DispatchOrderNotificationsInput {
  authenticatedEmail: string;
  isAdmin: boolean;
  requestedRecipientEmail?: string;
  subject?: string;
  eventType?: string;
  order?: OrderNotificationPayload;
  defaultAdminEmail: string;
  telegramChatIds?: string | string[];
  telegramChatId2?: string;
}

export interface DispatchNotificationResult {
  queued: boolean;
  from: string;
  to: string;
  admin_to: string;
  subject: string;
  event_type: string;
  delivery_mode: 'smtp' | 'resend' | 'audit_logged_no_smtp_credentials';
  admin_email_sent: boolean;
  customer_email_sent: boolean;
  telegram_mode: 'telegram_bot' | 'not_configured';
  telegram_sent: boolean;
  telegram_sent_count?: number;
  telegram_total_recipients?: number;
  telegram_chat_ids?: string[];
}

export function sanitizeHeaderText(value: unknown, maxLen = 160): string {
  return String(value ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeBodyText(value: unknown, maxLen = 300): string {
  return String(value ?? '')
    .replace(/\0+/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(currency: string, value: unknown): string {
  const num = Number(value);
  return `${currency} ${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
}

function formatDeliveryLabel(method?: string): string {
  if (method === 'express') return 'Express Chilled (Next-day UAE)';
  if (method === 'same_day') return 'Same-Day Dubai';
  return 'Standard UAE Delivery';
}

function formatPaymentLabel(method?: string, status?: string): string {
  const base = method === 'cod' ? 'Cash on Delivery (UAE)' : 'UAE Online Payment Gateway';
  return status ? `${base} (${sanitizeHeaderText(status, 40)})` : base;
}

export function buildOrderNotificationContent(
  input: DispatchOrderNotificationsInput,
): {
  adminSubject: string;
  customerSubject: string;
  plainText: string;
  htmlBody: string;
} {
  const order = input.order || {};
  const currency = sanitizeHeaderText(order.currency || 'AED', 10) || 'AED';
  const orderNumber = sanitizeHeaderText(order.order_number || '', 40);
  const customerName = sanitizeHeaderText(order.customer_name || 'PetDrop Customer', 100);
  const customerEmail = sanitizeHeaderText(order.customer_email || input.authenticatedEmail, 120);
  const customerPhone = sanitizeHeaderText(order.customer_phone || '', 40);

  const addr = order.shipping_address || {};
  const addressParts = [
    sanitizeHeaderText(addr.street, 140),
    sanitizeHeaderText(addr.building, 80),
    sanitizeHeaderText(addr.apartment, 60),
    sanitizeHeaderText(addr.area, 80),
    sanitizeHeaderText(addr.city, 80),
    sanitizeHeaderText(addr.emirate, 80),
  ].filter(Boolean);
  const addressLine = addressParts.join(', ');
  const instructions = sanitizeBodyText(addr.delivery_instructions, 200);

  const items = Array.isArray(order.items) ? order.items.slice(0, 50) : [];
  const itemLines = items.map((item) => {
    const qty = Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1)));
    const name = sanitizeHeaderText(item.name || 'Item', 120);
    const variant = sanitizeHeaderText(item.variant_label, 60);
    const sku = sanitizeHeaderText(item.sku, 40);
    const lineTotal = formatMoney(currency, item.line_total);
    const details = [variant, sku ? `SKU: ${sku}` : ''].filter(Boolean).join(' · ');
    return `- ${qty}x ${name}${details ? ` (${details})` : ''} — ${lineTotal}`;
  });

  const totalText = formatMoney(currency, order.total);
  const baseSubject =
    sanitizeHeaderText(input.subject, 160) ||
    (orderNumber ? `PetDrop Order ${orderNumber}` : 'PetDrop Order Notification');
  const adminSubject = orderNumber
    ? `New PetDrop Order ${orderNumber} (${totalText})`
    : `New PetDrop Notification: ${baseSubject}`;

  const textLines: string[] = [
    orderNumber ? `New PetDrop Order: ${orderNumber}` : baseSubject,
    `Total: ${totalText}`,
    `Payment: ${formatPaymentLabel(order.payment_method, order.payment_status)}`,
    `Delivery: ${formatDeliveryLabel(order.delivery_method)}`,
    '',
    `Customer: ${customerName}`,
    `Email: ${customerEmail}`,
  ];

  if (customerPhone) textLines.push(`Phone: ${customerPhone}`);
  if (addressLine) textLines.push(`Address: ${addressLine}`);
  if (instructions) textLines.push(`Instructions: ${instructions}`);
  if (order.requires_prescription) {
    textLines.push(
      `Prescription: Required${order.prescription_id ? ` (Ref: ${sanitizeHeaderText(order.prescription_id, 64)})` : ''}`,
    );
  }

  if (itemLines.length > 0) {
    textLines.push('', 'Items:', ...itemLines);
  }

  if (order.total !== undefined) {
    textLines.push(
      '',
      `Subtotal: ${formatMoney(currency, order.subtotal)}`,
      ...(Number(order.discount) > 0
        ? [
            `Discount${order.coupon_code ? ` (${sanitizeHeaderText(order.coupon_code, 30)})` : ''}: -${formatMoney(currency, order.discount)}`,
          ]
        : []),
      `Shipping: ${Number(order.shipping_fee) === 0 ? 'Complimentary' : formatMoney(currency, order.shipping_fee)}`,
      `UAE VAT (5%): ${formatMoney(currency, order.tax)}`,
      `Total: ${totalText}`,
    );
  }

  const plainText = textLines.join('\n');

  const htmlRows = items
    .map((item) => {
      const qty = Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1)));
      const name = escapeHtml(sanitizeHeaderText(item.name || 'Item', 120));
      const variant = sanitizeHeaderText(item.variant_label, 60);
      const lineTotal = escapeHtml(formatMoney(currency, item.line_total));
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #E5E9E3;font-size:14px;color:#303A34;">
          ${qty}&times; <strong>${name}</strong>${variant ? ` <span style="color:#8A928C;">(${escapeHtml(variant)})</span>` : ''}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #E5E9E3;font-size:14px;color:#303A34;text-align:right;white-space:nowrap;">
          ${lineTotal}
        </td>
      </tr>`;
    })
    .join('');

  const htmlBody = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F6F3E9;font-family:system-ui,-apple-system,sans-serif;color:#303A34;">
    <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E9E3;border-radius:16px;padding:28px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#285943;">PetDrop UAE · Order Alert</p>
      <h1 style="margin:0 0 18px;font-size:22px;color:#303A34;">${escapeHtml(orderNumber ? `Order ${orderNumber}` : baseSubject)}</h1>
      <div style="background:#EEF4ED;border:1px solid #A8C99A;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:14px;">
        <div><strong>Total:</strong> ${escapeHtml(totalText)}</div>
        <div><strong>Payment:</strong> ${escapeHtml(formatPaymentLabel(order.payment_method, order.payment_status))}</div>
        <div><strong>Delivery:</strong> ${escapeHtml(formatDeliveryLabel(order.delivery_method))}</div>
      </div>
      <div style="font-size:14px;line-height:1.55;margin-bottom:18px;">
        <div><strong>Customer:</strong> ${escapeHtml(customerName)}</div>
        <div><strong>Email:</strong> ${escapeHtml(customerEmail)}</div>
        ${customerPhone ? `<div><strong>Phone:</strong> ${escapeHtml(customerPhone)}</div>` : ''}
        ${addressLine ? `<div><strong>Address:</strong> ${escapeHtml(addressLine)}</div>` : ''}
        ${instructions ? `<div><strong>Delivery Notes:</strong> ${escapeHtml(instructions)}</div>` : ''}
        ${order.requires_prescription ? `<div><strong>Veterinary Prescription:</strong> Required${order.prescription_id ? ` (${escapeHtml(sanitizeHeaderText(order.prescription_id, 64))})` : ''}</div>` : ''}
      </div>
      ${
        htmlRows
          ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px;">${htmlRows}</table>`
          : ''
      }
      ${
        order.total !== undefined
          ? `<div style="border-top:2px solid #E5E9E3;padding-top:12px;font-size:14px;line-height:1.6;">
              <div style="display:flex;justify-content:space-between;"><span>Subtotal:</span><span>${escapeHtml(formatMoney(currency, order.subtotal))}</span></div>
              <div style="display:flex;justify-content:space-between;"><span>Shipping:</span><span>${Number(order.shipping_fee) === 0 ? 'Complimentary' : escapeHtml(formatMoney(currency, order.shipping_fee))}</span></div>
              <div style="display:flex;justify-content:space-between;"><span>UAE VAT (5%):</span><span>${escapeHtml(formatMoney(currency, order.tax))}</span></div>
              <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:700;color:#285943;margin-top:6px;"><span>Total:</span><span>${escapeHtml(totalText)}</span></div>
            </div>`
          : ''
      }
    </div>
  </body>
</html>`;

  return {
    adminSubject,
    customerSubject: baseSubject,
    plainText,
    htmlBody,
  };
}

function formatDubaiTimestamp(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dubai',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function buildTelegramOrderMessage(
  input: DispatchOrderNotificationsInput,
): {
  htmlMessage: string;
  fallbackText: string;
} {
  const { plainText } = buildOrderNotificationContent(input);
  const order = input.order || {};
  const currency = sanitizeHeaderText(order.currency || 'AED', 10) || 'AED';
  const orderNumber = sanitizeHeaderText(order.order_number || '', 40);
  const customerName = sanitizeHeaderText(order.customer_name || 'PetDrop Customer', 100);
  const customerEmail = sanitizeHeaderText(order.customer_email || input.authenticatedEmail, 120);
  const customerPhone = sanitizeHeaderText(order.customer_phone || '', 40);
  const paymentStatus = sanitizeHeaderText(order.payment_status || '', 40);
  const gatewayRef = sanitizeHeaderText(order.gateway_reference || '', 80);
  const cardScheme = sanitizeHeaderText(order.card_scheme || '', 30);
  const cardPan = sanitizeHeaderText(order.card_pan || '', 30);
  const totalText = formatMoney(currency, order.total);

  const isCod = order.payment_method === 'cod';
  const isPaid = paymentStatus.toLowerCase() === 'paid';
  const paymentBadge = isCod
    ? `🟠 <b>Cash on Delivery (UAE)</b> · ${escapeHtml(paymentStatus || 'Collect on Delivery')}`
    : isPaid
      ? `🟢 <b>PAID ONLINE · N-Genius</b>`
      : `🟡 <b>N-Genius Online</b>${paymentStatus ? ` (${escapeHtml(paymentStatus)})` : ''}`;

  const addr = order.shipping_address || {};
  const emirate = sanitizeHeaderText(addr.emirate, 80);
  const city = sanitizeHeaderText(addr.city, 80);
  const area = sanitizeHeaderText(addr.area, 80);
  const street = sanitizeHeaderText(addr.street, 140);
  const building = sanitizeHeaderText(addr.building, 80);
  const apartment = sanitizeHeaderText(addr.apartment, 60);
  const instructions = sanitizeBodyText(addr.delivery_instructions, 200);

  const hasValidCoords =
    typeof addr.lat === 'number' &&
    typeof addr.lng === 'number' &&
    Number.isFinite(addr.lat) &&
    Number.isFinite(addr.lng) &&
    Math.abs(addr.lat) <= 90 &&
    Math.abs(addr.lng) <= 180;

  const divider = '━━━━━━━━━━━━━━━━━━━━';
  const lines: string[] = [
    `🐾 <b>NEW PETDROP ORDER ALERT</b>`,
    `<i>${escapeHtml(formatDubaiTimestamp())} (UAE)</i>`,
    divider,
  ];

  if (orderNumber) {
    lines.push(`🧾 <b>Order ID:</b> <code>${escapeHtml(orderNumber)}</code>`);
  }
  lines.push(`💰 <b>Order Total:</b> <b>${escapeHtml(totalText)}</b>`);
  lines.push(`💳 <b>Payment:</b> ${paymentBadge}`);
  if (cardScheme || cardPan) {
    lines.push(`   └ Card: <code>${escapeHtml([cardScheme, cardPan].filter(Boolean).join(' '))}</code>`);
  }
  if (gatewayRef) {
    lines.push(`   └ N-Genius Ref: <code>${escapeHtml(gatewayRef)}</code>`);
  }
  lines.push(`🚚 <b>Delivery:</b> ${escapeHtml(formatDeliveryLabel(order.delivery_method))}`);
  lines.push(`📦 <b>Despatch:</b> ⏳ Waiting for manual courier booking`);

  lines.push('', `👤 <b>CUSTOMER DETAILS</b>`);
  lines.push(`• <b>Name:</b> ${escapeHtml(customerName)}`);
  if (customerPhone) {
    lines.push(`• <b>Phone:</b> <code>${escapeHtml(customerPhone)}</code>`);
  }
  if (customerEmail) {
    lines.push(`• <b>Email:</b> ${escapeHtml(customerEmail)}`);
  }

  const locationHead = [emirate, city && city !== emirate ? city : '', area]
    .filter(Boolean)
    .join(' · ');
  const locationStreet = [street, building, apartment ? `Apt ${apartment}` : '']
    .filter(Boolean)
    .join(', ');

  if (locationHead || locationStreet || instructions || hasValidCoords) {
    lines.push('', `📍 <b>DELIVERY ADDRESS</b>`);
    if (locationHead) {
      lines.push(`• <b>Emirate / Area:</b> ${escapeHtml(locationHead)}`);
    }
    if (locationStreet) {
      lines.push(`• <b>Address:</b> ${escapeHtml(locationStreet)}`);
    }
    if (hasValidCoords) {
      const latStr = Number(addr.lat).toFixed(6);
      const lngStr = Number(addr.lng).toFixed(6);
      lines.push(
        `• <b>GPS Pin:</b> <a href="https://maps.google.com/?q=${latStr},${lngStr}">Open in Google Maps (${latStr}, ${lngStr})</a>`,
      );
    }
    if (instructions) {
      lines.push(`<blockquote>📝 <b>Delivery Note:</b> ${escapeHtml(instructions)}</blockquote>`);
    }
  }

  if (order.requires_prescription) {
    const rxRef = sanitizeHeaderText(order.prescription_id, 64);
    lines.push(
      '',
      `🩺 <b>VETERINARY PRESCRIPTION REQUIRED</b>${rxRef ? `\n• <b>Rx Ref:</b> <code>${escapeHtml(rxRef)}</code>` : ''}`,
    );
  }

  const items = Array.isArray(order.items) ? order.items.slice(0, 50) : [];
  if (items.length > 0) {
    const totalUnits = items.reduce(
      (sum, item) => sum + Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1))),
      0,
    );
    lines.push('', `🛒 <b>ORDER ITEMS (${totalUnits} ${totalUnits === 1 ? 'unit' : 'units'})</b>`);

    const maxRenderedItems = 20;
    const shownItems = items.slice(0, maxRenderedItems);
    shownItems.forEach((item, idx) => {
      const qty = Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1)));
      const name = escapeHtml(sanitizeHeaderText(item.name || 'Item', 120));
      const variant = sanitizeHeaderText(item.variant_label, 60);
      const sku = sanitizeHeaderText(item.sku, 40);
      const unitPrice = escapeHtml(formatMoney(currency, item.unit_price));
      const lineTotal = escapeHtml(formatMoney(currency, item.line_total));

      lines.push(
        `${idx + 1}. <b>${name}</b>${variant ? ` <i>(${escapeHtml(variant)})</i>` : ''}`,
      );
      lines.push(
        `   ${qty} × ${unitPrice} = <b>${lineTotal}</b>${sku ? ` · <code>${escapeHtml(sku)}</code>` : ''}`,
      );
    });
    if (items.length > maxRenderedItems) {
      lines.push(`<i>… +${items.length - maxRenderedItems} more items (see PetDrop Admin)</i>`);
    }
  }

  if (order.total !== undefined) {
    lines.push('', `🧮 <b>PAYMENT SUMMARY</b>`);
    if (order.subtotal !== undefined) {
      lines.push(`• Subtotal: ${escapeHtml(formatMoney(currency, order.subtotal))}`);
    }
    if (Number(order.discount) > 0) {
      const coupon = sanitizeHeaderText(order.coupon_code, 30);
      lines.push(
        `• Discount${coupon ? ` (<code>${escapeHtml(coupon)}</code>)` : ''}: -${escapeHtml(formatMoney(currency, order.discount))}`,
      );
    }
    if (order.shipping_fee !== undefined) {
      const shippingLabel =
        Number(order.shipping_fee) === 0
          ? 'Complimentary'
          : escapeHtml(formatMoney(currency, order.shipping_fee));
      lines.push(`• Shipping: ${shippingLabel}`);
    }
    if (order.tax !== undefined) {
      lines.push(`• UAE VAT (5%): ${escapeHtml(formatMoney(currency, order.tax))}`);
    }
    lines.push(divider);
    lines.push(`<b>GRAND TOTAL: ${escapeHtml(totalText)}</b>`);
  }

  lines.push(
    '',
    `⚡ <i>Next step: Book courier shipment and enter the Track ID in PetDrop Admin for Order ${orderNumber ? escapeHtml(orderNumber) : 'tracking'}.</i>`,
  );

  let htmlMessage = lines.join('\n');
  if (htmlMessage.length > 3950) {
    htmlMessage = `${htmlMessage.slice(0, 3850).replace(/<[^>]*$/, '')}\n\n<i>… Message truncated. View full order in PetDrop Admin.</i>`;
  }

  return {
    htmlMessage,
    fallbackText: plainText,
  };
}

function getEmailTransportConfig() {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPassword = (process.env.SMTP_PASSWORD || '').trim();
  const smtpConfigured = Boolean(
    smtpHost &&
      !smtpHost.includes('example.com') &&
      smtpUser &&
      !smtpUser.startsWith('YOUR_') &&
      smtpPassword &&
      !smtpPassword.startsWith('YOUR_'),
  );
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const resendConfigured = Boolean(resendApiKey && !resendApiKey.startsWith('YOUR_'));

  const configuredFrom = (process.env.DEFAULT_FROM_EMAIL || '').trim();
  const fromAddress =
    smtpConfigured &&
    smtpHost.includes('gmail.com') &&
    (!configuredFrom || configuredFrom === 'orders@petdrop.ae')
      ? `PetDrop Orders <${smtpUser}>`
      : configuredFrom || smtpUser || 'orders@petdrop.ae';

  return {
    smtpConfigured,
    smtpHost,
    smtpPort: Number(process.env.SMTP_PORT || 465),
    smtpSecure:
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : Number(process.env.SMTP_PORT || 465) === 465,
    smtpUser,
    smtpPassword,
    resendConfigured,
    resendApiKey,
    fromAddress,
  };
}

async function sendEmailViaConfiguredProvider(
  cfg: ReturnType<typeof getEmailTransportConfig>,
  params: {
    to: string;
    subject: string;
    text: string;
    html: string;
    replyTo?: string;
  },
): Promise<boolean> {
  if (cfg.smtpConfigured) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPassword,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from: cfg.fromAddress,
      to: params.to,
      replyTo: params.replyTo,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    return true;
  }

  if (cfg.resendConfigured) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.fromAddress,
        to: [params.to],
        reply_to: params.replyTo,
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`Resend HTTP ${res.status}`);
    }
    return true;
  }

  return false;
}

export function resolveTelegramChatIds(
  overrideIds?: string | string[],
  additionalId?: string,
): string[] {
  const rawList: unknown[] = [
    ...(Array.isArray(overrideIds) ? overrideIds : [overrideIds]),
    additionalId,
    process.env.TELEGRAM_CHAT_ID,
    process.env.TELEGRAM_CHAT_ID_2,
    process.env.TELEGRAM_SECOND_CHAT_ID,
    process.env.TELEGRAM_CHAT_IDS,
  ];

  const uniqueIds = new Set<string>();

  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const tokens = item.split(/[,;\r\n\s]+/);
    for (const token of tokens) {
      const trimmed = token.trim();
      if (trimmed && !trimmed.startsWith('YOUR_') && !trimmed.startsWith('#')) {
        uniqueIds.add(trimmed);
      }
    }
  }

  return Array.from(uniqueIds);
}

export interface TelegramSendResult {
  mode: 'telegram_bot' | 'not_configured';
  sent: boolean;
  sent_count: number;
  total_recipients: number;
  chat_ids: string[];
}

export async function sendTelegramOrderMessage(
  text: string,
  chatIdsOrOptions?:
    | string
    | string[]
    | {
        chatIds?: string | string[];
        additionalChatId?: string;
        parseMode?: 'HTML';
        fallbackText?: string;
      },
): Promise<TelegramSendResult> {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  let overrideIds: string | string[] | undefined;
  let additionalId: string | undefined;
  let parseMode: 'HTML' | undefined;
  let fallbackText: string | undefined;

  if (typeof chatIdsOrOptions === 'string' || Array.isArray(chatIdsOrOptions)) {
    overrideIds = chatIdsOrOptions;
  } else if (chatIdsOrOptions && typeof chatIdsOrOptions === 'object') {
    overrideIds = chatIdsOrOptions.chatIds;
    additionalId = chatIdsOrOptions.additionalChatId;
    parseMode = chatIdsOrOptions.parseMode;
    fallbackText = chatIdsOrOptions.fallbackText;
  }

  const chatIds = resolveTelegramChatIds(overrideIds, additionalId);

  if (!botToken || botToken.startsWith('YOUR_') || chatIds.length === 0) {
    return {
      mode: 'not_configured',
      sent: false,
      sent_count: 0,
      total_recipients: chatIds.length,
      chat_ids: chatIds,
    };
  }

  const payloadText = text.slice(0, 4000);
  const outcomes = await Promise.allSettled(
    chatIds.map(async (chatId) => {
      const bodyPayload: Record<string, unknown> = {
        chat_id: chatId,
        text: payloadText,
        disable_web_page_preview: true,
        ...(parseMode ? { parse_mode: parseMode } : {}),
      };

      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok && parseMode && fallbackText) {
        // Retry once as plain text if Telegram rejects formatting on an unexpected character
        const fallbackRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: fallbackText.slice(0, 4000),
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (fallbackRes.ok) {
          return chatId;
        }
        throw new Error(`Telegram HTTP ${fallbackRes.status} for chat_id ${chatId}`);
      }

      if (!res.ok) {
        throw new Error(`Telegram HTTP ${res.status} for chat_id ${chatId}`);
      }
      return chatId;
    }),
  );

  let sentCount = 0;
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') {
      sentCount += 1;
    } else {
      console.warn(
        'Telegram order notification delivery error:',
        outcome.reason instanceof Error ? outcome.reason.message : 'send failed',
      );
    }
  }

  return {
    mode: 'telegram_bot',
    sent: sentCount > 0,
    sent_count: sentCount,
    total_recipients: chatIds.length,
    chat_ids: chatIds,
  };
}

export async function dispatchOrderNotifications(
  input: DispatchOrderNotificationsInput,
): Promise<DispatchNotificationResult> {
  const eventType = sanitizeHeaderText(input.eventType || 'general', 60) || 'general';
  const adminEmail =
    sanitizeHeaderText(
      process.env.ADMIN_NOTIFICATION_EMAIL || input.defaultAdminEmail,
      120,
    ) || input.defaultAdminEmail;

  // Prevent arbitrary third-party email relay from non-admin callers
  const customerTo =
    input.isAdmin && input.requestedRecipientEmail
      ? sanitizeHeaderText(input.requestedRecipientEmail, 120)
      : sanitizeHeaderText(input.authenticatedEmail, 120);

  const { adminSubject, customerSubject, plainText, htmlBody } =
    buildOrderNotificationContent(input);

  const cfg = getEmailTransportConfig();
  const deliveryMode: DispatchNotificationResult['delivery_mode'] = cfg.smtpConfigured
    ? 'smtp'
    : cfg.resendConfigured
      ? 'resend'
      : 'audit_logged_no_smtp_credentials';

  const shouldNotifyAdminAndTelegram = eventType === 'order_created';
  const sendCustomerPromise =
    customerTo && (cfg.smtpConfigured || cfg.resendConfigured)
      ? sendEmailViaConfiguredProvider(cfg, {
          to: customerTo,
          subject: customerSubject,
          text: plainText,
          html: htmlBody,
        })
      : Promise.resolve(false);

  const sendAdminPromise =
    shouldNotifyAdminAndTelegram && adminEmail && (cfg.smtpConfigured || cfg.resendConfigured)
      ? sendEmailViaConfiguredProvider(cfg, {
          to: adminEmail,
          subject: adminSubject,
          text: plainText,
          html: htmlBody,
          replyTo: customerTo || undefined,
        })
      : Promise.resolve(false);

  const { htmlMessage: telegramHtmlMessage, fallbackText: telegramFallbackText } =
    buildTelegramOrderMessage(input);

  const sendTelegramPromise = shouldNotifyAdminAndTelegram
    ? sendTelegramOrderMessage(telegramHtmlMessage, {
        chatIds: input.telegramChatIds,
        additionalChatId: input.telegramChatId2,
        parseMode: 'HTML',
        fallbackText: telegramFallbackText,
      })
    : Promise.resolve({
        mode: 'not_configured' as const,
        sent: false,
        sent_count: 0,
        total_recipients: 0,
        chat_ids: [] as string[],
      });

  const [customerOutcome, adminOutcome, telegramOutcome] = await Promise.allSettled([
    sendCustomerPromise,
    sendAdminPromise,
    sendTelegramPromise,
  ]);

  if (customerOutcome.status === 'rejected') {
    console.warn(
      'Customer notification email failed:',
      customerOutcome.reason instanceof Error ? customerOutcome.reason.message : 'send error',
    );
  }
  if (adminOutcome.status === 'rejected') {
    console.warn(
      'Admin notification email failed:',
      adminOutcome.reason instanceof Error ? adminOutcome.reason.message : 'send error',
    );
  }

  const telegramResult =
    telegramOutcome.status === 'fulfilled'
      ? telegramOutcome.value
      : {
          mode: 'telegram_bot' as const,
          sent: false,
          sent_count: 0,
          total_recipients: 0,
          chat_ids: [] as string[],
        };

  return {
    queued: true,
    from: cfg.fromAddress,
    to: customerTo,
    admin_to: adminEmail,
    subject: customerSubject,
    event_type: eventType,
    delivery_mode: deliveryMode,
    admin_email_sent: adminOutcome.status === 'fulfilled' && adminOutcome.value === true,
    customer_email_sent: customerOutcome.status === 'fulfilled' && customerOutcome.value === true,
    telegram_mode: telegramResult.mode,
    telegram_sent: telegramResult.sent,
    telegram_sent_count: telegramResult.sent_count,
    telegram_total_recipients: telegramResult.total_recipients,
    telegram_chat_ids: telegramResult.chat_ids,
  };
}

export interface PrescriptionNotificationPayload {
  prescription_id: string;
  pet_name?: string;
  pet_species?: string;
  clinic_name?: string;
  product_name?: string;
  file_name?: string;
  file_mime?: string;
  file_size_bytes?: number;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  user_id?: string;
  order_number?: string;
}

export function buildTelegramPrescriptionMessage(
  payload: PrescriptionNotificationPayload,
): {
  htmlMessage: string;
  fallbackText: string;
} {
  const rxId = sanitizeHeaderText(payload.prescription_id, 80);
  const petName = sanitizeHeaderText(payload.pet_name || 'Pet', 80);
  const species = sanitizeHeaderText(payload.pet_species || 'dog', 40);
  const clinic = sanitizeHeaderText(payload.clinic_name || '', 120);
  const productName = sanitizeHeaderText(payload.product_name || '', 120);
  const fileName = sanitizeHeaderText(payload.file_name || 'prescription_document', 140);
  const fileMime = sanitizeHeaderText(payload.file_mime || 'file', 60);
  const customerName = sanitizeHeaderText(payload.customer_name || 'PetDrop Customer', 100);
  const customerEmail = sanitizeHeaderText(payload.customer_email || '—', 120);
  const customerPhone = sanitizeHeaderText(payload.customer_phone || '', 40);
  const userId = sanitizeHeaderText(payload.user_id || '', 80);
  const orderNumber = sanitizeHeaderText(payload.order_number || '', 40);

  const fileSizeKb =
    typeof payload.file_size_bytes === 'number' && payload.file_size_bytes > 0
      ? `${Math.round(payload.file_size_bytes / 1024)} KB`
      : '';

  const divider = '━━━━━━━━━━━━━━━━━━━━';
  const htmlLines: string[] = [
    `🩺 <b>NEW VETERINARY PRESCRIPTION UPLOADED</b>`,
    `<i>${escapeHtml(formatDubaiTimestamp())} (UAE)</i>`,
    divider,
    `📋 <b>Prescription ID:</b> <code>${escapeHtml(rxId)}</code>`,
    `🐾 <b>Pet Name:</b> <b>${escapeHtml(petName)}</b> <i>(${escapeHtml(species)})</i>`,
  ];

  if (clinic) {
    htmlLines.push(`🏥 <b>Veterinary Clinic:</b> ${escapeHtml(clinic)}`);
  }
  if (productName) {
    htmlLines.push(`💊 <b>Required For:</b> <b>${escapeHtml(productName)}</b>`);
  }
  if (orderNumber) {
    htmlLines.push(`🧾 <b>Associated Order:</b> <code>${escapeHtml(orderNumber)}</code>`);
  }

  htmlLines.push(
    `📄 <b>File:</b> <code>${escapeHtml(fileName)}</code> (${escapeHtml(fileMime)}${fileSizeKb ? ` · ${escapeHtml(fileSizeKb)}` : ''})`,
  );

  htmlLines.push('', `👤 <b>CUSTOMER DETAILS</b>`);
  htmlLines.push(`• <b>Name:</b> ${escapeHtml(customerName)}`);
  if (customerEmail && customerEmail !== '—') {
    htmlLines.push(`• <b>Email:</b> ${escapeHtml(customerEmail)}`);
  }
  if (customerPhone) {
    htmlLines.push(`• <b>Phone:</b> <code>${escapeHtml(customerPhone)}</code>`);
  }
  if (userId) {
    htmlLines.push(`• <b>User UID:</b> <code>${escapeHtml(userId)}</code>`);
  }

  htmlLines.push(
    divider,
    `⚡ <i>Action required: Open PetDrop Admin &rarr; Prescriptions to review and approve/reject this prescription.</i>`,
  );

  const plainLines: string[] = [
    `NEW VETERINARY PRESCRIPTION UPLOADED`,
    `Date: ${formatDubaiTimestamp()} (UAE)`,
    `Prescription ID: ${rxId}`,
    `Pet: ${petName} (${species})`,
  ];
  if (clinic) plainLines.push(`Clinic: ${clinic}`);
  if (productName) plainLines.push(`Product: ${productName}`);
  if (orderNumber) plainLines.push(`Order: ${orderNumber}`);
  plainLines.push(`File: ${fileName} (${fileMime}${fileSizeKb ? `, ${fileSizeKb}` : ''})`);
  plainLines.push(`Customer: ${customerName} | ${customerEmail}${customerPhone ? ` | ${customerPhone}` : ''}`);
  if (userId) plainLines.push(`UID: ${userId}`);
  plainLines.push(`Action required: Review in PetDrop Admin -> Prescriptions queue.`);

  return {
    htmlMessage: htmlLines.join('\n'),
    fallbackText: plainLines.join('\n'),
  };
}

export async function sendTelegramPrescriptionAlert(
  payload: PrescriptionNotificationPayload,
  options?: {
    chatIds?: string | string[];
    additionalChatId?: string;
  },
): Promise<TelegramSendResult> {
  const { htmlMessage, fallbackText } = buildTelegramPrescriptionMessage(payload);
  return sendTelegramOrderMessage(htmlMessage, {
    chatIds: options?.chatIds,
    additionalChatId: options?.additionalChatId,
    parseMode: 'HTML',
    fallbackText,
  });
}

