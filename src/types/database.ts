export type OutletStatus = 'OPEN' | 'PRE_ORDER' | 'CLOSED';
export type OptionGroupType = 'REQUIRED' | 'PREFERENCE' | 'ADDON';
export type DiscountType = 'PERCENT' | 'FIXED';
export type ServiceType = 'PICKUP' | 'DINE_IN' | 'DELIVERY';
export type PaymentMethod = 'QRIS' | 'CASH' | 'TRANSFER';
export type PaymentStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'REJECTED';
export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'NEW'
  | 'COOKING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';
export type SupportReportStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface BankInfo {
  bank_name: string;
  account_number: string;
  account_holder: string;
}

export interface Outlet {
  id: string;
  slug: string;
  name: string;
  area: string;
  address: string;
  maps_url: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OutletSettings {
  id: string;
  outlet_id: string;
  status: OutletStatus;
  open_time: string;
  close_time: string;
  whatsapp_number: string;
  qris_image_url: string;
  bank_info: BankInfo;
  delivery_fee_flat: number;
  preorder_notice: string;
  closed_notice: string;
  updated_at: string;
}

export interface Category {
  id: string;
  outlet_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface ProductOption {
  id: string;
  outlet_id: string;
  group_id: string;
  name: string;
  extra_price: number;
  is_available: boolean;
  sort_order: number;
}

export interface ProductOptionGroup {
  id: string;
  outlet_id: string;
  product_id: string;
  name: string;
  group_type: OptionGroupType;
  is_required: boolean;
  min_select: number;
  max_select: number;
  sort_order: number;
  options?: ProductOption[];
}

export interface Product {
  id: string;
  outlet_id: string;
  category_id: string | null;
  name: string;
  description: string;
  base_price: number;
  image_url: string;
  is_best_seller: boolean;
  is_available: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  option_groups?: ProductOptionGroup[];
}

export interface Coupon {
  id: string;
  outlet_id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order: number;
  quota_limit: number | null;
  used_count: number;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SelectedOptionSnapshot {
  option_id: string;
  group_name: string;
  group_type: OptionGroupType;
  name: string;
  extra_price: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  base_price: number;
  unit_price: number;
  quantity: number;
  line_total: number;
  selected_options: SelectedOptionSnapshot[];
  special_notes: string;
  created_at: string;
}

export interface Order {
  id: string;
  outlet_id: string;
  order_date: string;
  queue_number: number;
  ticket_code: string;
  customer_name: string;
  customer_whatsapp: string;
  service_type: ServiceType;
  delivery_address: string;
  delivery_landmark: string;
  notes: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_proof_url: string;
  payment_expires_at: string | null;
  cash_tendered: number | null;
  cash_change: number | null;
  order_status: OrderStatus;
  cancel_reason: string;
  coupon_id: string | null;
  coupon_code: string;
  subtotal: number;
  discount_amount: number;
  delivery_fee: number;
  grand_total: number;
  is_walkin_pos: boolean;
  created_by_user_id?: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
}

export interface ActivityLog {
  id: string;
  outlet_id: string;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface SupportReport {
  id: string;
  outlet_id: string;
  reporter_name: string;
  reporter_whatsapp: string;
  ticket_code: string;
  category: string;
  message: string;
  status: SupportReportStatus;
  admin_notes: string;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  cartItemId: string;
  product: Product;
  selectedOptions: ProductOption[];
  selectedOptionSnapshots: SelectedOptionSnapshot[];
  specialNotes: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface LiveQueueTicket {
  ticket_code: string;
  queue_number: number;
  order_status: OrderStatus;
  service_type: ServiceType;
  updated_at: string;
}

export interface CreatedOrderResult {
  id: string;
  outlet_id: string;
  order_date: string;
  queue_number: number;
  ticket_code: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_expires_at: string | null;
  order_status: OrderStatus;
  subtotal: number;
  discount_amount: number;
  delivery_fee: number;
  grand_total: number;
  cash_change: number | null;
}

export type UserRole = 'SUPER_ADMIN' | 'OWNER' | 'KASIR';

export type AdminPermission =
  | 'QUEUE'
  | 'POS'
  | 'SHIFT'
  | 'CATALOG'
  | 'REPORTS'
  | 'SETTINGS'
  | 'AUDIT_LOGS'
  | 'USERS';

export interface AppUser {
  id: string;
  outlet_id: string | null;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  is_active: boolean;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface KasirShift {
  id: string;
  outlet_id: string;
  user_id: string;
  user_name: string;
  shift_date: string;
  opening_cash: number;
  closing_cash: number | null;
  notes: string;
  status: 'OPEN' | 'CLOSED';
  opened_at: string;
  closed_at: string | null;
}
