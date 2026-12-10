export type PetType = 'dog' | 'cat' | 'both' | 'small_pet';
export type ProductType =
  | 'food'
  | 'medicine'
  | 'supplement'
  | 'grooming'
  | 'toy'
  | 'accessory'
  | 'hygiene';

export type StaffRole =
  | 'SUPER_ADMIN'
  | 'STORE_MANAGER'
  | 'INVENTORY_MANAGER'
  | 'ORDER_MANAGER';

export type OrderStatus =
  | 'Pending'
  | 'Awaiting Payment'
  | 'Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus =
  | 'Pending'
  | 'Awaiting Payment'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export type PrescriptionStatus =
  | 'Not Required'
  | 'Required'
  | 'Uploaded'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Expired';

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  price: number;
  compare_at_price?: number;
  stock: number;
  image?: string;
  specifications?: Record<string, string>;
  ingredients?: string;
}

export interface MedicineInformation {
  active_ingredients: string;
  intended_use: string;
  manufacturer: string;
  storage_requirements: string;
  safety_warnings: string;
  usage_guidance: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brand_id: string;
  category_id: string;
  category_ids?: string[];
  pet_type: PetType;
  product_type: ProductType;
  description: string;
  images: string[];
  price: number;
  compare_at_price?: number;
  variants: ProductVariant[];
  stock: number;
  specifications: Record<string, string>;
  ingredients: string;
  medicine_information?: MedicineInformation;
  prescription_required: boolean;
  featured: boolean;
  best_seller: boolean;
  published: boolean;
  rating: number;
  review_count: number;
  seo_title?: string;
  seo_description?: string;
  created_at?: unknown;
  updated_at?: unknown;
}

export type CategoryCardTheme = 'amber' | 'forest' | 'sage' | 'sand';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  parent_id?: string;
  display_order: number;
  active: boolean;
  card_subtitle?: string;
  card_cta_label?: string;
  card_theme?: CategoryCardTheme;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logo?: string;
  description: string;
  website?: string;
  active: boolean;
}

export interface CartItem {
  product_id: string;
  variant_id?: string;
  variant_label?: string;
  sku: string;
  name: string;
  image: string;
  unit_price: number;
  quantity: number;
  prescription_required: boolean;
}

export interface CustomerAddress {
  id: string;
  user_id: string;
  label?: string;
  full_name: string;
  phone: string;
  country: string;
  emirate: string;
  city: string;
  area?: string;
  street: string;
  building?: string;
  apartment?: string;
  postal_code?: string;
  delivery_instructions?: string;
  lat?: number;
  lng?: number;
  is_default: boolean;
}

export interface OrderTimelineEntry {
  status: string;
  note: string;
  timestamp: string;
  actor?: string;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string;
  idempotency_key: string;
  items: CartItem[];
  customer_snapshot: {
    name: string;
    email: string;
    phone: string;
  };
  shipping_address_snapshot: Omit<CustomerAddress, 'id' | 'user_id' | 'is_default'>;
  delivery_method: 'standard' | 'express' | 'same_day';
  payment_method: 'cod' | 'card_gateway';
  subtotal: number;
  discount: number;
  coupon_code?: string;
  shipping_fee: number;
  tax: number;
  total: number;
  currency: string;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  prescription_status: PrescriptionStatus;
  prescription_id?: string;
  tracking_number?: string;
  courier_name?: string;
  server_signature: string;
  timeline: OrderTimelineEntry[];
  created_at?: unknown;
  updated_at?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  min_order_amount: number;
  max_uses: number;
  uses_count: number;
  active: boolean;
}

export interface Review {
  id: string;
  product_id: string;
  user_id: string;
  author_name: string;
  rating: number;
  title?: string;
  comment: string;
  verified_purchase: boolean;
  approved: boolean;
  created_at?: unknown;
}

export interface Prescription {
  id: string;
  user_id: string;
  order_id?: string;
  product_id?: string;
  product_name?: string;
  pet_name: string;
  pet_species: 'dog' | 'cat' | 'other';
  clinic_name?: string;
  vet_name?: string;
  file_name: string;
  file_mime: string;
  file_size_bytes: number;
  private_storage_ref: string;
  status: Exclude<PrescriptionStatus, 'Not Required'>;
  review_notes?: string;
  reviewed_by?: string;
  created_at?: unknown;
  updated_at?: unknown;
}

export type BannerPlacement =
  | 'hero_slide'
  | 'announcement'
  | 'weekly_deals'
  | 'subscribe_save'
  | 'homepage_promo'
  | 'pet_care_tip'
  | 'section_marker';

export interface Banner {
  id: string;
  placement: BannerPlacement;
  headline: string;
  description?: string;
  cta_label?: string;
  destination_url?: string;
  image?: string;
  display_order?: number;
  secondary_cta_enabled?: boolean;
  active: boolean;
}

export interface StarterBundle {
  id: string;
  title: string;
  slug: string;
  pet_type: PetType;
  product_ids: string[];
  bundle_price: number;
  compare_at_price: number;
  description?: string;
  image?: string;
  display_order: number;
  active: boolean;
}

export type ShowcaseCardTheme = 'amber' | 'forest';
export type ShowcaseCardDomeSide = 'left' | 'right';

export interface ShowcaseCard {
  id: string;
  title: string;
  subtitle?: string;
  cta_label: string;
  destination_url: string;
  theme: ShowcaseCardTheme;
  dome_side: ShowcaseCardDomeSide;
  images: string[];
  display_order: number;
  active: boolean;
}

export interface StoreSettings {
  brand_name: string;
  domain: string;
  tagline: string;
  currency_code: string;
  vat_rate_percent: number;
  free_shipping_threshold: number;
  standard_shipping_fee: number;
  express_shipping_fee: number;
  same_day_shipping_fee?: number;
  cod_enabled: boolean;
  online_gateway_enabled: boolean;
  restricted_medicine_sales_enabled: boolean;
  support_email: string;
  support_phone: string;
  default_country: string;
  emirates: string[];
  hero_scroll_seconds?: number;
  telegram_chat_id?: string;
  telegram_chat_id_2?: string;
}

export interface AdminMember {
  id: string;
  uid: string;
  email: string;
  role: StaffRole;
  active: boolean;
}

export interface InventoryRecord {
  id: string;
  product_id: string;
  sku: string;
  quantity_on_hand: number;
  reserved_quantity: number;
  reorder_threshold: number;
  supplier_name?: string;
}

export interface InventoryMovement {
  id: string;
  product_id: string;
  sku: string;
  delta: number;
  reason:
    | 'restock'
    | 'order_reservation'
    | 'order_fulfillment'
    | 'cancellation_release'
    | 'manual_adjustment'
    | 'damaged';
  actor_uid: string;
  note?: string;
  created_at?: unknown;
}
