/* Created by Vioniqa */
export type UserRole = "ADMIN" | "STAFF";
export type RoundingRule = "NONE" | "NEAREST_5" | "NEAREST_10" | "CEIL_5" | "CEIL_10";
export type BarcodeType = "EAN13" | "CODE128";
export type ProductCategory = "SUNGLASSES" | "OPTICAL_FRAME" | "LENS" | "CONTACT_LENS" | "ACCESSORY";
export type InvoiceStatus = "DRAFT" | "APPROVED" | "CANCELLED";
export type SaleStatus = "COMPLETED" | "CANCELLED";
export type MarketplaceSyncStatus = "NOT_SYNCED" | "PENDING" | "SYNCED" | "FAILED";

export interface Branch {
  id: number;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
}

export interface PublicBranch {
  id: number;
  code: string;
  name: string;
}

export type UserPermissions = Record<string, Record<string, boolean>>;

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  branch_id: number;
  branch_name: string | null;
  allowed_branch_ids: number[];
  permissions?: UserPermissions;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in_minutes: number;
  user: User;
}

export interface Supplier {
  id: number;
  vkn: string;
  name: string;
  tax_office: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  brand_ids: number[];
  last_invoice_date?: string | null;
  created_at: string;
}

export interface Brand {
  id: number;
  name: string;
  short_code: string;
  profit_margin_percent: string;
  rounding_rule: RoundingRule;
  aliases: string[] | null;
  is_active: boolean;
  supplier_ids: number[];
  created_at: string;
}

export interface LensOption {
  id: number;
  brand_name: string;
  model_name: string;
  index_code: string | null;
  default_price: string;
  is_active: boolean;
  created_at: string;
}

export interface Product {
  id: number;
  barcode: string;
  barcode_type: BarcodeType;
  custom_sku: string | null;
  brand_id: number;
  brand_name: string | null;
  brand_short_code: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  category: ProductCategory;
  name: string | null;
  model_code: string;
  color_code: string | null;
  ekartman: string | null;
  net_cost_price: string;
  vat_rate: string;
  sale_price: string;
  stock_quantity: number;
  is_manual_price: boolean;
  is_active: boolean;
  gtin: string | null;
  gender: string | null;
  woocommerce_sync_status: MarketplaceSyncStatus;
  trendyol_sync_status: MarketplaceSyncStatus;
  created_at: string;
  updated_at: string;
}

export interface BarcodeLabel {
  product_id: number;
  store_name: string;
  brand_code: string;
  brand_name: string;
  model_code: string;
  color_code: string | null;
  ekartman: string | null;
  barcode: string;
  barcode_type: BarcodeType;
  sale_price: string;
  label_size: string;
  zpl: string;
}

export interface PurchaseInvoiceItem {
  id: number;
  line_number: number;
  product_id: number | null;
  brand_id: number | null;
  brand_name: string | null;
  brand_short_code: string | null;
  raw_item_name: string;
  seller_item_code: string | null;
  parsed_model_code: string | null;
  parsed_color_code: string | null;
  parsed_ekartman: string | null;
  parsed_gender?: string | null;
  parsed_category?: ProductCategory | null;
  custom_sku: string | null;
  quantity: number;
  unit_price_excl_vat: string;
  discount_rate: string;
  discount_amount: string;
  vat_rate: string;
  vat_amount: string;
  net_cost_price: string;
  suggested_sale_price: string;
  final_sale_price: string;
  line_total: string;
}

export interface PurchaseInvoice {
  id: number;
  branch_id: number;
  branch_name: string | null;
  invoice_uuid: string;
  invoice_number: string;
  supplier_id: number;
  supplier_name: string | null;
  supplier_vkn: string | null;
  supplier_phone?: string | null;
  supplier_tax_office?: string | null;
  supplier_address?: string | null;
  supplier_is_registered?: boolean;
  invoice_date: string;
  currency_code: string;
  subtotal_amount: string;
  discount_total: string;
  tax_total: string;
  total_amount: string;
  status: InvoiceStatus;
  source: string;
  notes: string | null;
  approved_at: string | null;
  created_at: string;
  auto_created_supplier: boolean;
  auto_created_brands: string[];
  items: PurchaseInvoiceItem[];
}

export interface EDMStatus {
  configured: boolean;
  environment: "TEST" | "LIVE" | string;
  endpoint: string;
  username: string;
}

export interface EDMInvoicePreviewItem {
  invoice_uuid: string;
  invoice_number: string;
  issue_date: string;
  sender_vkn: string;
  supplier_name: string;
  customer_name: string;
  payable_amount: string;
  currency_code: string;
  direction: string;
  profile_id: string | null;
  status: string | null;
  already_imported: boolean;
}

export interface SalesFormItem {
  id: number;
  product_id: number;
  brand_id: number;
  brand_name: string | null;
  product_name_snapshot: string | null;
  barcode_snapshot: string | null;
  lens_info?: string | null;
  lens_price?: string;
  quantity: number;
  unit_sale_price: string;
  line_total: string;
}

export interface EyeRxRow {
  sph: string;
  cyl: string;
  ax: string;
}

export interface PrescriptionData {
  right_far: EyeRxRow;
  right_near: EyeRxRow;
  left_far: EyeRxRow;
  left_near: EyeRxRow;
}

export interface Patient {
  id: number;
  branch_id: number;
  branch_name: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  has_glasses_rx: boolean;
  has_lens_rx: boolean;
  prescription_data: PrescriptionData | null;
  notes: string | null;
  sales_count: number;
  total_spent: string;
  last_visit_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PatientDetail extends Patient {
  sales: SalesForm[];
}

export interface SalesForm {
  id: number;
  branch_id: number;
  branch_name: string | null;
  patient_id: number | null;
  form_no: string;
  customer_name: string;
  customer_phone: string | null;
  customer_address: string | null;
  prescription_notes: string | null;
  staff_id: number;
  staff_name: string | null;
  cash_amount: string;
  card_amount: string;
  total_amount: string;
  status: SaleStatus;
  cancel_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
  items: SalesFormItem[];
}

export interface DashboardSummary {
  total_products: number;
  total_stock_units: number;
  low_stock_count: number;
  total_brands: number;
  total_suppliers: number;
  draft_invoices_count: number;
  today_cash: string;
  today_card: string;
  today_total: string;
  today_sales_count: number;
}

export interface BrandDailyLedgerRow {
  brand_id: number;
  brand_name: string;
  brand_short_code: string;
  units_sold: number;
  cash_total: string;
  card_total: string;
  grand_total: string;
}

export interface DailyBrandLedger {
  target_date: string;
  rows: BrandDailyLedgerRow[];
  total_units: number;
  total_cash: string;
  total_card: string;
  grand_total: string;
}

export interface MonthlyLedgerDayRow {
  sale_date: string;
  transaction_count: number;
  cash_total: string;
  card_total: string;
  daily_total: string;
}

export interface MonthlyCashLedger {
  start_date: string;
  end_date: string;
  rows: MonthlyLedgerDayRow[];
  total_transactions: number;
  total_cash: string;
  total_card: string;
  grand_total: string;
}

export interface MonthlyHistoryRow {
  year: number;
  month: number;
  month_key: string;
  transaction_count: number;
  cash_total: string;
  card_total: string;
  grand_total: string;
}

export interface MonthlyHistoryResponse {
  rows: MonthlyHistoryRow[];
  grand_total: string;
  total_transactions: number;
}

export interface BrandStockBreakdownRow {
  brand_id: number;
  brand_name: string;
  brand_short_code: string;
  sunglasses_units: number;
  optical_units: number;
  other_units: number;
  total_units: number;
  model_count: number;
}

export interface RecentPatientItem {
  id: number;
  full_name: string;
  phone: string | null;
  address: string | null;
  branch_id: number;
  branch_name: string;
  has_glasses_rx: boolean;
  has_lens_rx: boolean;
  created_at: string;
}

export interface ExecutiveOverview {
  sunglasses_units: number;
  optical_units: number;
  other_units: number;
  total_stock_units: number;
  brand_stock: BrandStockBreakdownRow[];
  recent_patients: RecentPatientItem[];
}

export interface AuditLogItem {
  id: number;
  user_id: number | null;
  username_snapshot: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  diff: Record<string, { old: unknown; new: unknown }> | null;
  ip_address: string | null;
  user_agent: string | null;
  description: string | null;
  created_at: string;
}

export interface AuditLogListResponse {
  total: number;
  items: AuditLogItem[];
}

export interface HealthResponse {
  status: string;
  app_name: string;
  store_name: string;
  version: string;
  environment: string;
}

export type MarketplacePlatform = "WOOCOMMERCE" | "TRENDYOL";

export interface MarketplaceConfig {
  platform: MarketplacePlatform;
  is_enabled: boolean;
  auto_sync_on_stock_change: boolean;
  auto_create_as_draft: boolean;
  store_url: string | null;
  seller_id: string | null;
  api_key_masked: string | null;
  has_api_key: boolean;
  has_api_secret: boolean;
  has_webhook_secret: boolean;
  price_markup_percent: string;
  sync_branch_ids: number[];
  last_test_at: string | null;
  last_sync_at: string | null;
  last_error: string | null;
  is_configured: boolean;
}

export interface MarketplaceSyncLog {
  id: number;
  platform: string;
  action: string;
  status: string;
  items_processed: number;
  items_succeeded: number;
  items_failed: number;
  message: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface MarketplaceTestResult {
  platform: MarketplacePlatform;
  ok: boolean;
  message: string;
  details: Record<string, unknown> | null;
}

export interface MarketplaceSyncPreviewItem {
  sku: string;
  barcode: string;
  title: string;
  stock_quantity: number;
  base_price: number;
  marketplace_price: number;
  payload: Record<string, unknown>;
}

export interface MarketplaceSyncResult {
  platform: MarketplacePlatform;
  dry_run: boolean;
  status: string;
  items_processed: number;
  items_succeeded: number;
  items_failed: number;
  message: string;
  preview: MarketplaceSyncPreviewItem[];
}

export interface EdmConfig {
  environment: "LIVE" | "TEST";
  wsdl_url: string;
  username: string;
  has_password: boolean;
  is_configured: boolean;
  config_source: "DATABASE" | "ENV" | "NONE";
  last_test_at: string | null;
  last_test_ok: boolean | null;
  last_error: string | null;
}

export interface EdmTestResult {
  ok: boolean;
  message: string;
  environment: string;
  endpoint: string;
}
