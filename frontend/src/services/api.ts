/* Created by Vioniqa */
import type {
  AuditLogListResponse,
  BarcodeLabel,
  Branch,
  Brand,
  DailyBrandLedger,
  DashboardSummary,
  EDMInvoicePreviewItem,
  EDMStatus,
  EdmConfig,
  EdmTestResult,
  ExecutiveOverview,
  HealthResponse,
  LensOption,
  MarketplaceConfig,
  MarketplacePlatform,
  MarketplaceSyncLog,
  MarketplaceSyncResult,
  MarketplaceTestResult,
  MonthlyCashLedger,
  MonthlyHistoryResponse,
  Patient,
  PatientDetail,
  PrescriptionData,
  Product,
  PurchaseInvoice,
  RoundingRule,
  SalesForm,
  Supplier,
  TokenResponse,
  User,
  UserRole,
} from "../types/erp";

const API_BASE = "/api/v1";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      detail = `HTTP ${res.status}`;
    }
    if (res.status === 401 && token && !url.includes("/auth/login")) {
      unauthorizedHandler?.();
    }
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthResponse>("/health"),

  // Branches
  listPublicBranches: () => request<{ id: number; code: string; name: string }[]>(`${API_BASE}/auth/branches`),
  listBranches: (token: string) => request<Branch[]>(`${API_BASE}/branches`, {}, token),

  // Auth & Users
  login: (username: string, password: string, branch_id?: number) =>
    request<TokenResponse>(`${API_BASE}/auth/login/json`, {
      method: "POST",
      body: JSON.stringify({ username, password, ...(branch_id ? { branch_id } : {}) }),
    }),
  switchBranch: (token: string, branch_id: number) =>
    request<TokenResponse>(
      `${API_BASE}/auth/switch-branch`,
      { method: "POST", body: JSON.stringify({ branch_id }) },
      token
    ),
  logout: (token: string) =>
    request<{ message: string }>(`${API_BASE}/auth/logout`, { method: "POST" }, token),
  me: (token: string) => request<User>(`${API_BASE}/auth/me`, {}, token),
  listUsers: (token: string) => request<User[]>(`${API_BASE}/auth/users`, {}, token),
  createUser: (
    token: string,
    payload: {
      username: string;
      email: string;
      full_name: string;
      password: string;
      role: UserRole;
      branch_id: number;
      allowed_branch_ids?: number[];
    }
  ) =>
    request<User>(`${API_BASE}/auth/users`, { method: "POST", body: JSON.stringify(payload) }, token),
  updateUserBranches: (token: string, userId: number, allowed_branch_ids: number[]) =>
    request<User>(
      `${API_BASE}/auth/users/${userId}/branches`,
      { method: "PATCH", body: JSON.stringify({ allowed_branch_ids }) },
      token
    ),
  updateUserPermissions: (
    token: string,
    userId: number,
    permissions: Record<string, Record<string, boolean>>
  ) =>
    request<User>(
      `${API_BASE}/auth/users/${userId}/permissions`,
      { method: "PATCH", body: JSON.stringify({ permissions }) },
      token
    ),
  adminResetPassword: (token: string, userId: number, new_password: string) =>
    request<{ message: string }>(
      `${API_BASE}/auth/users/${userId}/password`,
      { method: "PATCH", body: JSON.stringify({ new_password }) },
      token
    ),
  changeOwnPassword: (token: string, current_password: string, new_password: string) =>
    request<{ message: string }>(
      `${API_BASE}/auth/change-password`,
      { method: "POST", body: JSON.stringify({ current_password, new_password }) },
      token
    ),

  // Suppliers & Brands
  listSuppliers: (token: string) => request<Supplier[]>(`${API_BASE}/suppliers`, {}, token),
  createSupplier: (
    token: string,
    payload: { vkn: string; name: string; phone?: string; email?: string; address?: string; notes?: string }
  ) =>
    request<Supplier>(`${API_BASE}/suppliers`, { method: "POST", body: JSON.stringify(payload) }, token),
  updateSupplier: (
    token: string,
    supplierId: number,
    payload: {
      name?: string;
      tax_office?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      notes?: string | null;
      is_active?: boolean;
    }
  ) =>
    request<Supplier>(
      `${API_BASE}/suppliers/${supplierId}`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    ),
  linkSupplierBrand: (token: string, supplierId: number, brandId: number) =>
    request<{ message: string }>(`${API_BASE}/suppliers/${supplierId}/brands/${brandId}`, { method: "POST" }, token),
  unlinkSupplierBrand: (token: string, supplierId: number, brandId: number) =>
    request<{ message: string }>(`${API_BASE}/suppliers/${supplierId}/brands/${brandId}`, { method: "DELETE" }, token),
  deleteSupplier: (token: string, supplierId: number) =>
    request<{ message: string }>(`${API_BASE}/suppliers/${supplierId}`, { method: "DELETE" }, token),

  listBrands: (token: string) => request<Brand[]>(`${API_BASE}/brands`, {}, token),
  createBrand: (
    token: string,
    payload: { name: string; short_code: string; profit_margin_percent: number; rounding_rule: RoundingRule }
  ) =>
    request<Brand>(`${API_BASE}/brands`, { method: "POST", body: JSON.stringify(payload) }, token),
  updateBrand: (
    token: string,
    brandId: number,
    payload: {
      name?: string;
      short_code?: string;
      profit_margin_percent?: number;
      rounding_rule?: RoundingRule;
      recalculate_product_prices?: boolean;
    }
  ) =>
    request<Brand>(`${API_BASE}/brands/${brandId}`, { method: "PUT", body: JSON.stringify(payload) }, token),
  deleteBrand: (token: string, brandId: number) =>
    request<{ message: string }>(`${API_BASE}/brands/${brandId}`, { method: "DELETE" }, token),

  listLenses: (token: string) => request<LensOption[]>(`${API_BASE}/lenses`, {}, token),
  createLens: (
    token: string,
    payload: {
      brand_name: string;
      model_name: string;
      index_code?: string;
      default_price?: number;
    }
  ) => request<LensOption>(`${API_BASE}/lenses`, { method: "POST", body: JSON.stringify(payload) }, token),
  updateLens: (
    token: string,
    lensId: number,
    payload: {
      brand_name?: string;
      model_name?: string;
      index_code?: string;
      default_price?: number;
    }
  ) =>
    request<LensOption>(
      `${API_BASE}/lenses/${lensId}`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    ),
  deleteLens: (token: string, lensId: number) =>
    request<{ message: string }>(`${API_BASE}/lenses/${lensId}`, { method: "DELETE" }, token),

  // Products & Barcodes
  listProducts: (token: string, search?: string, limit = 500) => {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    if (search) params.set("search", search);
    return request<Product[]>(`${API_BASE}/products?${params.toString()}`, {}, token);
  },
  getProductByBarcode: (token: string, barcode: string) =>
    request<Product>(`${API_BASE}/products/by-barcode/${encodeURIComponent(barcode)}`, {}, token),
  createProduct: (
    token: string,
    payload: {
      brand_id: number;
      supplier_id?: number | null;
      model_code: string;
      color_code?: string;
      ekartman?: string;
      custom_sku?: string;
      net_cost_price: number;
      sale_price?: number;
      stock_quantity: number;
    }
  ) =>
    request<Product>(`${API_BASE}/products`, { method: "POST", body: JSON.stringify(payload) }, token),
  overridePrice: (token: string, productId: number, sale_price: number, reason?: string) =>
    request<Product>(
      `${API_BASE}/products/${productId}/price-override`,
      { method: "POST", body: JSON.stringify({ sale_price, reason }) },
      token
    ),
  getBarcodeLabel: (token: string, productId: number, labelSize: "70x10" | "80x12" = "70x10") =>
    request<BarcodeLabel>(`${API_BASE}/products/${productId}/label?label_size=${labelSize}`, {}, token),
  deleteProduct: (token: string, productId: number) =>
    request<{ message: string }>(`${API_BASE}/products/${productId}`, { method: "DELETE" }, token),

  // Admin Data Management (Reset / Clear)
  getAdminDataCounts: (token: string) =>
    request<{
      products: number;
      sales: number;
      patients: number;
      invoices: number;
      brands: number;
      suppliers: number;
      lenses?: number;
      marketplace_logs?: number;
      audit_logs: number;
    }>(`${API_BASE}/admin-data/counts`, {}, token),
  clearAdminData: (token: string, target: string) =>
    request<{ message: string }>(`${API_BASE}/admin-data/clear/${encodeURIComponent(target)}`, { method: "POST" }, token),

  // EDM e-Fatura (UBL-TR)
  listInvoices: (token: string) => request<PurchaseInvoice[]>(`${API_BASE}/invoices`, {}, token),
  getEdmStatus: (token: string) => request<EDMStatus>(`${API_BASE}/invoices/edm/status`, {}, token),
  previewEdmInvoices: (
    token: string,
    payload: { start_date: string; end_date: string; direction?: "IN" | "OUT"; limit?: number }
  ) =>
    request<EDMInvoicePreviewItem[]>(
      `${API_BASE}/invoices/edm/preview`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),
  importEdmInvoicesByUuids: (
    token: string,
    payload: { uuids: string[]; direction?: "IN" | "OUT"; auto_approve?: boolean }
  ) =>
    request<PurchaseInvoice[]>(
      `${API_BASE}/invoices/edm/import-uuids`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),
  previewEdmInvoiceHtml: (
    token: string,
    payload: { invoice_uuid: string; direction?: "IN" | "OUT" }
  ) =>
    request<{ invoice_number?: string | null; invoice_uuid?: string | null; html: string }>(
      `${API_BASE}/invoices/edm/preview-html`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),
  getInvoiceHtml: (token: string, invoiceId: number) =>
    request<{ invoice_number?: string | null; invoice_uuid?: string | null; html: string }>(
      `${API_BASE}/invoices/${invoiceId}/html`,
      {},
      token
    ),
  uploadInvoiceXml: (token: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<PurchaseInvoice>(`${API_BASE}/invoices/upload-xml`, { method: "POST", body: fd }, token);
  },
  importSampleInvoice: (token: string) =>
    request<PurchaseInvoice>(`${API_BASE}/invoices/import-sample`, { method: "POST" }, token),
  deleteInvoice: (token: string, invoiceId: number) =>
    request<{ message: string }>(`${API_BASE}/invoices/${invoiceId}`, { method: "DELETE" }, token),
  approveInvoice: (
    token: string,
    invoiceId: number,
    items: Array<{
      item_id: number;
      skip?: boolean;
      brand_id?: number;
      parsed_model_code?: string;
      parsed_color_code?: string;
      parsed_ekartman?: string;
      parsed_gender?: string;
      parsed_category?: string;
      custom_sku?: string;
      final_sale_price?: number;
    }>,
    targetBranchId?: number
  ) =>
    request<PurchaseInvoice>(
      `${API_BASE}/invoices/${invoiceId}/approve`,
      {
        method: "POST",
        body: JSON.stringify({
          items,
          ...(targetBranchId ? { target_branch_id: targetBranchId } : {}),
        }),
      },
      token
    ),

  // Patients (Hasta Takibi)
  listPatients: (token: string, search?: string) => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<Patient[]>(`${API_BASE}/patients${qs}`, {}, token);
  },
  getPatient: (token: string, patientId: number) =>
    request<PatientDetail>(`${API_BASE}/patients/${patientId}`, {}, token),
  createPatient: (
    token: string,
    payload: {
      first_name: string;
      last_name: string;
      phone?: string;
      address?: string;
      has_glasses_rx?: boolean;
      has_lens_rx?: boolean;
      prescription_data?: PrescriptionData | null;
      notes?: string;
    }
  ) =>
    request<Patient>(`${API_BASE}/patients`, { method: "POST", body: JSON.stringify(payload) }, token),
  updatePatient: (
    token: string,
    patientId: number,
    payload: {
      first_name?: string;
      last_name?: string;
      phone?: string;
      address?: string;
      has_glasses_rx?: boolean;
      has_lens_rx?: boolean;
      prescription_data?: PrescriptionData | null;
      notes?: string;
    }
  ) =>
    request<Patient>(
      `${API_BASE}/patients/${patientId}`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    ),

  // POS Sales Form (Hızlı Satış)
  listSales: (
    token: string,
    opts?: { saleDate?: string; branchId?: number; allBranches?: boolean; limit?: number }
  ) => {
    const params = new URLSearchParams();
    if (opts?.saleDate) params.set("sale_date", opts.saleDate);
    if (opts?.branchId) params.set("branch_id", String(opts.branchId));
    if (opts?.allBranches) params.set("all_branches", "true");
    if (opts?.limit) params.set("limit", String(opts.limit));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<SalesForm[]>(`${API_BASE}/sales${qs}`, {}, token);
  },
  updateSale: (
    token: string,
    saleId: number,
    payload: {
      customer_name?: string;
      customer_phone?: string;
      customer_address?: string;
      prescription_notes?: string;
      lens_info?: string;
      lens_price?: number;
      cash_amount?: number;
      card_amount?: number;
    }
  ) =>
    request<SalesForm>(
      `${API_BASE}/sales/${saleId}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),
  deleteSale: (token: string, saleId: number) =>
    request<{ message: string }>(`${API_BASE}/sales/${saleId}`, { method: "DELETE" }, token),
  createSale: (
    token: string,
    payload: {
      patient_id?: number | null;
      customer_name: string;
      customer_phone?: string;
      customer_address?: string;
      has_glasses_rx?: boolean;
      has_lens_rx?: boolean;
      prescription_data?: PrescriptionData | null;
      prescription_notes?: string;
      cash_amount: number;
      card_amount: number;
      items: Array<{
        product_id: number;
        quantity: number;
        unit_sale_price?: number;
        lens_info?: string;
        lens_price?: number;
      }>;
    }
  ) =>
    request<SalesForm>(`${API_BASE}/sales`, { method: "POST", body: JSON.stringify(payload) }, token),
  cancelSale: (token: string, saleId: number, reason: string) =>
    request<SalesForm>(
      `${API_BASE}/sales/${saleId}/cancel`,
      { method: "POST", body: JSON.stringify({ reason }) },
      token
    ),

  // Admin Dashboard & Cash Ledgers (Branch-scoped)
  getDashboardSummary: (token: string, branchId?: number) => {
    const qs = branchId ? `?branch_id=${branchId}` : "";
    return request<DashboardSummary>(`${API_BASE}/dashboard/summary${qs}`, {}, token);
  },
  getDailyBrandLedger: (token: string, targetDate?: string, branchId?: number) => {
    const params = new URLSearchParams();
    if (targetDate) params.set("target_date", targetDate);
    if (branchId) params.set("branch_id", String(branchId));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<DailyBrandLedger>(`${API_BASE}/dashboard/daily-brand-ledger${qs}`, {}, token);
  },
  getMonthlyCashLedger: (
    token: string,
    opts?: { year?: number; month?: number; days?: number; branchId?: number }
  ) => {
    const params = new URLSearchParams();
    if (opts?.year && opts?.month) {
      params.set("year", String(opts.year));
      params.set("month", String(opts.month));
    } else {
      params.set("days", String(opts?.days ?? 30));
    }
    if (opts?.branchId) params.set("branch_id", String(opts.branchId));
    return request<MonthlyCashLedger>(
      `${API_BASE}/dashboard/monthly-cash-ledger?${params.toString()}`,
      {},
      token
    );
  },
  getMonthlyHistory: (token: string, months = 12, branchId?: number) => {
    const params = new URLSearchParams({ months: String(months) });
    if (branchId) params.set("branch_id", String(branchId));
    return request<MonthlyHistoryResponse>(
      `${API_BASE}/dashboard/monthly-history?${params.toString()}`,
      {},
      token
    );
  },
  getExecutiveOverview: (token: string, branchId?: number) => {
    const qs = branchId ? `?branch_id=${branchId}` : "";
    return request<ExecutiveOverview>(`${API_BASE}/dashboard/executive-overview${qs}`, {}, token);
  },

  listAuditLogs: (token: string, action?: string) => {
    const qs = action ? `?action=${encodeURIComponent(action)}&limit=100` : "?limit=100";
    return request<AuditLogListResponse>(`${API_BASE}/audit-logs${qs}`, {}, token);
  },

  listMarketplaces: (token: string) =>
    request<MarketplaceConfig[]>(`${API_BASE}/marketplaces`, {}, token),
  updateMarketplace: (
    token: string,
    platform: MarketplacePlatform,
    payload: {
      is_enabled?: boolean;
      auto_sync_on_stock_change?: boolean;
      auto_create_as_draft?: boolean;
      store_url?: string;
      seller_id?: string;
      api_key?: string;
      api_secret?: string;
      webhook_secret?: string;
      price_markup_percent?: number;
      sync_branch_ids?: number[];
    }
  ) =>
    request<MarketplaceConfig>(
      `${API_BASE}/marketplaces/${platform}`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    ),
  testMarketplace: (token: string, platform: MarketplacePlatform) =>
    request<MarketplaceTestResult>(
      `${API_BASE}/marketplaces/${platform}/test`,
      { method: "POST" },
      token
    ),
  syncMarketplace: (token: string, platform: MarketplacePlatform, dryRun = false) =>
    request<MarketplaceSyncResult>(
      `${API_BASE}/marketplaces/${platform}/sync${dryRun ? "?dry_run=true" : ""}`,
      { method: "POST" },
      token
    ),
  listMarketplaceLogs: (token: string, platform?: MarketplacePlatform) => {
    const qs = platform ? `?platform=${platform}&limit=40` : "?limit=40";
    return request<MarketplaceSyncLog[]>(`${API_BASE}/marketplaces/logs${qs}`, {}, token);
  },

  getEdmSettings: (token: string) =>
    request<EdmConfig>(`${API_BASE}/edm-settings`, {}, token),
  updateEdmSettings: (
    token: string,
    payload: {
      environment?: "LIVE" | "TEST";
      wsdl_url?: string;
      username?: string;
      password?: string;
      clear_password?: boolean;
    }
  ) =>
    request<EdmConfig>(
      `${API_BASE}/edm-settings`,
      { method: "PUT", body: JSON.stringify(payload) },
      token
    ),
  testEdmSettings: (token: string) =>
    request<EdmTestResult>(`${API_BASE}/edm-settings/test`, { method: "POST" }, token),
};
