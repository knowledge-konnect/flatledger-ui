import { ApiResponse } from '../types/api';
import apiClient from './client';
import { unwrapArrayData } from './responseUtils';

/**
 * Payment Mode DTO
 * GET /payment-modes
 */
export interface PaymentModeDto {
  code: string; // Payment mode code: 'cash', 'cheque', 'neft', 'upi', etc.
  displayName: string; // Display name
}

/**
 * Maintenance Payment DTO
 * Contains full payment details
 */
export interface MaintenancePaymentDto {
  publicId: string; // UUID - primary identifier
  receiptId?: string;
  societyPublicId?: string; // UUID - society identifier
  flatPublicId: string; // UUID - flat identifier
  flatNumber: string; // Flat number for display
  amount: number;
  cashReceived?: number;
  paymentDate: string; // ISO 8601 DateTime format
  paymentModeName: string; // Payment mode display name
  paymentModeCode?: string; // Payment mode code (used for edit form)
  referenceNumber?: string | null; // Transaction/cheque reference
  receiptUrl?: string | null; // URL to receipt/proof
  notes?: string | null;
  category?: string | null;
  // Audit fields
  recordedByName?: string; // Recorded by user name
  createdAt: string;
  updatedAt?: string;
  reversedAt?: string | null;
  reversedBy?: number | null;
  reversalReason?: string | null;
  // Allocation info (returned inline with list)
  totalPaid?: number;
  allocations?: { billPublicId: string; allocatedAmount: number; period?: string | null }[];
  remainingAdvance?: number;
  /** Bill's current status: 'unpaid' | 'partial' | 'paid' | 'overdue'. Null for advance/OB rows. */
  billStatus?: string | null;
  /** Flat's total outstanding immediately after this payment was applied (null for records created before this field was added) */
  outstandingAfterPayment?: number | null;
  isReversed?: boolean;
}

/**
 * Create Maintenance Payment Request
 * POST /maintenance-payments
 */
export interface CreateMaintenancePaymentDto {
  /** Left out for income that belongs to the society, not a flat. */
  flatPublicId?: string;
  amount: number;
  paymentDate: string;
  paymentModeId: string;
  paymentModeCode?: string;
  referenceNumber?: string;
  receiptUrl?: string;  // URL to receipt/proof
  notes?: string;
  allocations?: { billPublicId: string; amount: number }[];
  openingBalanceAllocations?: { adjustmentPublicId: string; amount: number }[];
  advanceAmount?: number;
  category?: string; // optional category for one-time incomes (e.g., 'lift_usage_charges')
  /** Set after the user confirms that it is not the same payment again. */
  allowDuplicate?: boolean;
}

/** POST /maintenance-payments/many: flats that paid on the same day in the same way */
export interface CreateManyPaymentsDto {
  paymentDate: string;
  paymentModeCode: string;
  flats: { flatPublicId: string; amount: number }[];
  allowDuplicate?: boolean;
}

export interface PaymentAllocationDto {
  billPublicId: string;
  allocatedAmount: number;
  period?: string | null;
}

export interface CreateMaintenancePaymentResponse {
  receiptId?: string;
  cashReceived?: number;
  totalPaid: number;
  allocations: PaymentAllocationDto[];
  remainingAdvance: number;
}

/**
 * Update Maintenance Payment Request
 * PUT /maintenance-payments/{publicId}
 */
export interface UpdateMaintenancePaymentDto {
  amount?: number;
  paymentDate?: string; // ISO 8601 DateTime format
  paymentModeCode?: string;
  referenceNumber?: string;
  receiptUrl?: string;
  notes?: string;
}

/**
 * Maintenance Summary DTO
 * GET /maintenance-payments/summary?period=2026-02
 */
export interface MaintenanceSummaryDto {
  /** YYYY-MM format — may be absent from response */
  period?: string;
  totalCharges: number;
  totalCollected: number;
  /** Outstanding amount against generated bills only */
  billOutstanding: number;
  /** Remaining opening balance not yet cleared by payments */
  openingBalanceRemaining: number;
  /** selected-period unpaid bill balance only; opening balance is shown separately */
  totalOutstanding: number;
  collectionPercentage: number;
  /** Optional — not always returned by backend */
  totalFlats?: number;
  flatsPaid?: number;
  flatsPending?: number;
  /** Other income collected in the period (one-time incomes) */
  otherIncome?: number;
}

/** One flat's position in a month. toPay is everything owed up to that month, old dues included. */
export interface MonthFlat {
  flatPublicId: string;
  flatNo: string;
  ownerName?: string | null;
  contactMobile?: string | null;
  tenantName?: string | null;
  tenantMobile?: string | null;
  billed: number;
  paid: number;
  oldDues: number;
  toPay: number;
  status: 'paid' | 'partPaid' | 'due';
  lastReceiptId?: string | null;
  lastPaidOn?: string | null;
}

/** GET /maintenance-payments/month?period=2026-12 */
export interface MaintenanceMonth {
  societyName: string;
  period: string;
  earlierPeriod?: string | null;
  laterPeriod?: string | null;
  billed: number;
  received: number;
  flats: MonthFlat[];
}

/** GET /maintenance-payments/receipts/{receiptId} */
export interface PaymentReceipt {
  receiptId: string;
  societyName?: string | null;
  flatNo?: string | null;
  ownerName?: string | null;
  contactMobile?: string | null;
  tenantName?: string | null;
  tenantMobile?: string | null;
  paymentDate: string;
  paymentModeName?: string | null;
  referenceNumber?: string | null;
  recordedByName?: string | null;
  amount: number;
  oldDues: number;
  bills: { period: string; amount: number }[];
  advance: number;
  stillToPay?: number | null;
}

/**
 * Maintenance Payments API Service
 * All endpoints require authentication and active subscription
 * Society isolation is automatic via JWT token
 */
export const maintenanceApi = {
  async getMonth(period: string): Promise<MaintenanceMonth> {
    const response = await apiClient.get<ApiResponse<MaintenanceMonth>>('/maintenance-payments/month', { params: { period } });
    return response.data.data;
  },

  async getReceipt(receiptId: string): Promise<PaymentReceipt> {
    const response = await apiClient.get<ApiResponse<PaymentReceipt>>(`/maintenance-payments/receipts/${receiptId}`);
    return response.data.data;
  },

  /**
   * Create a new maintenance payment
   * POST /maintenance-payments
   * @param payload CreateMaintenancePaymentDto
   * @param idempotencyKey Optional request idempotency key
   * @returns Promise<CreateMaintenancePaymentResponse>
   */
  async createPayment(payload: CreateMaintenancePaymentDto, idempotencyKey?: string): Promise<CreateMaintenancePaymentResponse> {
    const body = {
      ...payload,
      paymentModeCode: payload.paymentModeCode ?? payload.paymentModeId,
      ...(payload.category ? { category: payload.category } : {}),
    };
    const response = await apiClient.post<ApiResponse<CreateMaintenancePaymentResponse>>('/maintenance-payments', body, {
      headers: idempotencyKey
        ? {
          'Idempotency-Key': idempotencyKey,
        }
        : undefined,
    });
    return response.data.data;
  },

  /** Saves all of them, or none. */
  async createMany(payload: CreateManyPaymentsDto, idempotencyKey: string): Promise<{ receiptId: string; flatPublicId: string; amount: number }[]> {
    const response = await apiClient.post('/maintenance-payments/many', payload, { headers: { 'Idempotency-Key': idempotencyKey } });
    return response.data.data;
  },

  async undoMany(receiptIds: string[]): Promise<void> {
    await apiClient.post('/maintenance-payments/many/undo', { receiptIds });
  },

  /**
   * Get payment by public ID
   * GET /maintenance-payments/{publicId}
   * @param publicId UUID of the payment
   * @returns Promise<MaintenancePaymentDto>
   */
  async getById(publicId: string): Promise<MaintenancePaymentDto> {
    const response = await apiClient.get<ApiResponse<MaintenancePaymentDto>>(`/maintenance-payments/${publicId}`);
    return response.data.data;
  },

  /**
   * Update payment details
   * PUT /maintenance-payments/{publicId}
   * @param publicId UUID of the payment
   * @param payload UpdateMaintenancePaymentDto
   * @returns Promise<MaintenancePaymentDto>
   */
  async updatePayment(publicId: string, payload: UpdateMaintenancePaymentDto): Promise<MaintenancePaymentDto> {
    const response = await apiClient.put<ApiResponse<MaintenancePaymentDto>>(`/maintenance-payments/${publicId}`, payload);
    return response.data.data;
  },

  /**
   * Delete payment
   * DELETE /maintenance-payments/{publicId}
   * @param publicId UUID of the payment
   * @returns Promise<void>
   */
  async deletePayment(publicId: string): Promise<void> {
    await apiClient.delete(`/maintenance-payments/${publicId}`);
  },

  /**
   * List all maintenance payments for the society (paginated)
   * GET /maintenance-payments?period=2026-03&page=1&pageSize=50
   * @param period Optional period filter in YYYY-MM format (must match /^\d{4}-\d{2}$/)
   * @param page Page number (default 1)
   * @param pageSize Page size (default 50, max 200)
   * @returns Promise<MaintenancePaymentDto[]>
   */
  async listBySociety(period?: string, page = 1, pageSize = 50): Promise<MaintenancePaymentDto[]> {
    if (period && !/^\d{4}-\d{2}$/.test(period)) {
      throw new Error('Period must be in YYYY-MM format (e.g., 2026-04)');
    }
    const params: Record<string, string | number> = { page, pageSize };
    if (period) params.period = period;
    const response = await apiClient.get<ApiResponse<unknown>>('/maintenance-payments', { params });
    return unwrapArrayData<MaintenancePaymentDto>(response.data.data, 'payments');
  },

  /**
   * Get maintenance payments for a specific flat
   * GET /maintenance-payments/flat/{flatPublicId}
   * @param flatPublicId UUID of the flat
   * @returns Promise<MaintenancePaymentDto[]>
   */
  async getByFlat(flatPublicId: string): Promise<MaintenancePaymentDto[]> {
    const response = await apiClient.get<ApiResponse<unknown>>(`/maintenance-payments/flat/${flatPublicId}`);
    return unwrapArrayData<MaintenancePaymentDto>(response.data.data, 'payments');
  },

  /**
   * Get available payment modes
   * GET /payment-modes
   * Returns list of payment mode codes and display names
   * @returns Promise<PaymentModeDto[]>
   */
  async getPaymentModes(): Promise<PaymentModeDto[]> {
    const response = await apiClient.get<ApiResponse<unknown>>('/payment-modes');
    return unwrapArrayData<PaymentModeDto>(response.data.data, 'modes');
  },

  /**
   * Get maintenance summary for a specific period
   * GET /maintenance-payments/summary?period=2026-02
   * @param period Billing period in YYYY-MM format
   * @returns Promise<MaintenanceSummaryDto>
   */
  async getSummary(period: string): Promise<MaintenanceSummaryDto> {
    const response = await apiClient.get<ApiResponse<MaintenanceSummaryDto>>('/maintenance-payments/summary', {
      params: { period }
    });
    return response.data.data;
  },
};

export const incomeApi = {
  /**
   * List non-maintenance income records for the society.
   * GET /income-payments?period=2026-03&page=1&pageSize=50&category=lift_usage_charges
   */
  async listBySociety(period?: string, page = 1, pageSize = 50, category?: string): Promise<MaintenancePaymentDto[]> {
    if (period && !/^\d{4}-\d{2}$/.test(period)) {
      throw new Error('Period must be in YYYY-MM format (e.g., 2026-04)');
    }

    const params: Record<string, string | number> = { page, pageSize };
    if (period) params.period = period;
    if (category) params.category = category;

    const response = await apiClient.get<ApiResponse<unknown>>('/income-payments', { params });
    return unwrapArrayData<MaintenancePaymentDto>(response.data.data, 'payments');
  },
};
