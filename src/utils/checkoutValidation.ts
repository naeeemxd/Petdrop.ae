export interface PhoneValidationResult {
  valid: boolean;
  reason?: string;
  normalized?: string;
}

const UAE_MOBILE_PREFIXES = new Set(['50', '52', '54', '55', '56', '58']);
const UAE_LANDLINE_PREFIXES = new Set(['2', '3', '4', '6', '7', '9']);

const BLOCKED_SUBSCRIBER_PATTERNS = new Set([
  '0000000',
  '1111111',
  '2222222',
  '3333333',
  '4444444',
  '5555555',
  '6666666',
  '7777777',
  '8888888',
  '9999999',
  '1234567',
  '0123456',
  '2345678',
  '3456789',
  '7654321',
  '9876543',
  '8765432',
  '5550190',
  '5550100',
]);

function hasSequentialRun(digits: string, minRun = 6): boolean {
  if (digits.length < minRun) return false;
  let asc = 1;
  let desc = 1;
  for (let i = 1; i < digits.length; i += 1) {
    const prev = Number(digits[i - 1]);
    const curr = Number(digits[i]);
    asc = curr - prev === 1 ? asc + 1 : 1;
    desc = prev - curr === 1 ? desc + 1 : 1;
    if (asc >= minRun || desc >= minRun) return true;
  }
  return false;
}

function hasLowEntropyOrRepeatingPattern(subscriberDigits: string): boolean {
  if (subscriberDigits.length < 6) return true;
  if (/^(\d)\1+$/.test(subscriberDigits)) return true;
  if (/(\d)\1{4,}/.test(subscriberDigits)) return true;
  if (/^(\d{2})\1{2,}\d?$/.test(subscriberDigits)) return true;
  if (/^(\d{3})\1{1,}\d?$/.test(subscriberDigits)) return true;
  if (BLOCKED_SUBSCRIBER_PATTERNS.has(subscriberDigits.slice(-7))) return true;
  if (subscriberDigits.startsWith('0000')) return true;
  if (hasSequentialRun(subscriberDigits, 6)) return true;

  const uniqueCount = new Set(subscriberDigits.split('')).size;
  if (subscriberDigits.length >= 7 && uniqueCount <= 2) return true;

  return false;
}

/**
 * Validates UAE (+971 / 05X / 0X) and international E.164 phone numbers,
 * rejecting incomplete values and fake/random/placeholder digit sequences.
 */
export function validateDeliveryPhone(raw: string): PhoneValidationResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'Phone number is required.' };
  }

  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return {
      valid: false,
      reason: 'Phone number may only contain digits, +, spaces, or dashes.',
    };
  }

  let compact = trimmed.replace(/[\s().-]/g, '');
  if (compact.startsWith('00')) {
    compact = `+${compact.slice(2)}`;
  }

  if (compact.indexOf('+', 1) !== -1) {
    return { valid: false, reason: 'Invalid "+" placement in phone number.' };
  }

  const hasPlus = compact.startsWith('+');
  const digits = hasPlus ? compact.slice(1) : compact;

  if (!/^\d+$/.test(digits)) {
    return { valid: false, reason: 'Please enter a valid numeric phone number.' };
  }

  if (digits.length < 8) {
    return {
      valid: false,
      reason: 'Phone number is incomplete. Enter full UAE (+971 5X XXX XXXX) or international number.',
    };
  }

  if (digits.length > 15) {
    return { valid: false, reason: 'Phone number is too long (maximum 15 digits).' };
  }

  // UAE number checks (+971..., 971..., 05..., 04..., etc.)
  const isUaeInternational =
    (hasPlus && digits.startsWith('971')) || (!hasPlus && digits.startsWith('971') && digits.length >= 11);
  const isUaeLocal = !hasPlus && /^0[2345679]/.test(digits);

  if (isUaeInternational || isUaeLocal) {
    let national = isUaeInternational ? digits.slice(3) : digits.slice(1);
    if (isUaeInternational && national.startsWith('0')) {
      national = national.slice(1);
    }

    if (national.startsWith('5')) {
      const mobilePrefix = national.slice(0, 2);
      if (!UAE_MOBILE_PREFIXES.has(mobilePrefix)) {
        return {
          valid: false,
          reason: 'Enter a valid UAE mobile operator code (50, 52, 54, 55, 56, or 58).',
        };
      }
      if (national.length !== 9) {
        return {
          valid: false,
          reason: 'UAE mobile numbers must have 7 digits after +971 5X (e.g. +971 50 482 1934).',
        };
      }
      const subscriber = national.slice(2);
      if (hasLowEntropyOrRepeatingPattern(subscriber)) {
        return {
          valid: false,
          reason: 'Please enter your real UAE phone number instead of a random or placeholder sequence.',
        };
      }
      return {
        valid: true,
        normalized: `+971 ${mobilePrefix} ${subscriber.slice(0, 3)} ${subscriber.slice(3)}`,
      };
    }

    const landlinePrefix = national.slice(0, 1);
    if (!UAE_LANDLINE_PREFIXES.has(landlinePrefix)) {
      return {
        valid: false,
        reason: 'Enter a valid UAE mobile (+971 5X) or landline (+971 2/3/4/6/7/9) number.',
      };
    }
    if (national.length !== 8) {
      return {
        valid: false,
        reason: 'UAE landline numbers must have 7 digits after the area code (e.g. +971 4 321 9876).',
      };
    }
    const subscriber = national.slice(1);
    if (hasLowEntropyOrRepeatingPattern(subscriber)) {
      return {
        valid: false,
        reason: 'Please enter a valid UAE phone number instead of repeated or sequential digits.',
      };
    }
    return {
      valid: true,
      normalized: `+971 ${landlinePrefix} ${subscriber.slice(0, 3)} ${subscriber.slice(3)}`,
    };
  }

  // International non-UAE number checks
  if (!hasPlus && digits.startsWith('0')) {
    return {
      valid: false,
      reason: 'Include country code (e.g. +971) for international or non-standard numbers.',
    };
  }

  const subscriberSlice = digits.length > 7 ? digits.slice(-8) : digits;
  if (hasLowEntropyOrRepeatingPattern(subscriberSlice) || hasSequentialRun(digits, 6)) {
    return {
      valid: false,
      reason: 'Please enter a genuine phone number instead of a placeholder or sequential digits.',
    };
  }

  return {
    valid: true,
    normalized: hasPlus ? `+${digits}` : `+${digits}`,
  };
}

const PLACEHOLDER_TEXT_VALUES = new Set([
  'test',
  'testing',
  'asdf',
  'asdfg',
  'qwerty',
  'zxcv',
  'none',
  'na',
  'n/a',
  'null',
  'undefined',
  'sample',
  'dummy',
  'fake',
  'random',
  'street',
  'address',
  'city',
  'home',
  'abc',
  'abcd',
  'abcde',
  'xyz',
  'xxx',
  'xxxx',
  '123',
  '1234',
  '12345',
  '123456',
]);

export function validateMeaningfulText(
  raw: string | undefined,
  fieldLabel: string,
  minLength: number,
  minLetters: number,
): { valid: boolean; reason?: string } {
  const value = (raw || '').trim();
  if (!value) {
    return { valid: false, reason: `${fieldLabel} is required.` };
  }
  if (value.length < minLength) {
    return {
      valid: false,
      reason: `${fieldLabel} must be at least ${minLength} characters.`,
    };
  }
  const normalizedLower = value.toLowerCase().replace(/[^a-z0-9/]/g, '');
  if (
    PLACEHOLDER_TEXT_VALUES.has(value.toLowerCase()) ||
    PLACEHOLDER_TEXT_VALUES.has(normalizedLower) ||
    /^(asdf|qwer|zxcv|test|fake|dummy|sample)/i.test(normalizedLower) && normalizedLower.length <= 12
  ) {
    return {
      valid: false,
      reason: `Please enter a real ${fieldLabel.toLowerCase()}.`,
    };
  }
  if (/(.)\1{4,}/i.test(value)) {
    return {
      valid: false,
      reason: `${fieldLabel} contains invalid repeated characters.`,
    };
  }
  const letters = value.match(/[a-zA-Z\u0600-\u06FF]/g) || [];
  if (letters.length < minLetters) {
    return {
      valid: false,
      reason: `${fieldLabel} must include a valid name (not just numbers or symbols).`,
    };
  }
  return { valid: true };
}

export interface CheckoutStep1Input {
  full_name: string;
  email: string;
  phone: string;
  country: string;
  emirate: string;
  city: string;
  street: string;
}

export function validateCheckoutStep1Input(input: CheckoutStep1Input): {
  valid: boolean;
  firstError?: string;
  errors: Partial<Record<keyof CheckoutStep1Input, string>>;
} {
  const errors: Partial<Record<keyof CheckoutStep1Input, string>> = {};

  const nameCheck = validateMeaningfulText(input.full_name, 'Full name', 2, 2);
  if (!nameCheck.valid) errors.full_name = nameCheck.reason;

  const emailTrimmed = (input.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
    errors.email = 'Valid email address is required.';
  }

  const phoneCheck = validateDeliveryPhone(input.phone);
  if (!phoneCheck.valid) errors.phone = phoneCheck.reason;

  const countryCheck = validateMeaningfulText(input.country, 'Country', 2, 2);
  if (!countryCheck.valid) errors.country = countryCheck.reason;

  const emirateCheck = validateMeaningfulText(input.emirate, 'Emirate / State', 2, 2);
  if (!emirateCheck.valid) errors.emirate = emirateCheck.reason;

  const cityCheck = validateMeaningfulText(input.city, 'City', 2, 2);
  if (!cityCheck.valid) errors.city = cityCheck.reason;

  const streetCheck = validateMeaningfulText(input.street, 'Street / Villa address', 5, 3);
  if (!streetCheck.valid) errors.street = streetCheck.reason;

  const firstError = Object.values(errors).find(Boolean);
  return {
    valid: !firstError,
    firstError,
    errors,
  };
}
