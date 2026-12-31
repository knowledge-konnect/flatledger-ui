import Papa from 'papaparse';
import { z } from 'zod';
import type { CreateFlatDto, FlatStatusDto } from '../api/flatsApi';
import { readExcel } from './readExcel';
import { emailField, mobileField } from './validation';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ParsedFlatRow {
  /** 0-based row index in the uploaded file (excluding header) */
  rowIndex: number;
  /** Raw values from the file */
  raw: Record<string, string>;
  /** Parsed and coerced payload ready for API, present only when valid */
  data?: CreateFlatDto;
  /** Per-field validation errors */
  errors: Record<string, string>;
  /** True when all required fields are valid */
  isValid: boolean;
}

// ---------------------------------------------------------------------------
// Zod schema for a single import row
// ---------------------------------------------------------------------------

/** The society's own status code for words such as "Owner", "Rented" or "Empty". An unknown word is returned as it is. */
function statusCodeOf(raw: string, statuses: FlatStatusDto[]): string {
  const word = raw.trim().toLowerCase().replace(/_/g, ' ');
  const names = (s: FlatStatusDto) => `${s.code.replace(/_/g, ' ')}|${s.displayName}`.toLowerCase();
  const same = statuses.find((s) => names(s).split('|').includes(word));
  const kind = [/tenant|rent/, /vacant|empty|unoccupied/, /owner|occupied/].find((k) => k.test(word));
  return (same ?? (kind && statuses.find((s) => kind.test(names(s)))))?.code ?? raw.trim();
}

const rowSchema = z.object({
  flatNo: z.string().min(1, 'Flat number is required').max(50, 'Use not more than 50 characters.'),
  ownerName: z.string().max(100, 'Use not more than 100 characters.'),
  contactMobile: mobileField,
  // Optional in file — if blank, the society default is injected before validation
  maintenanceAmount: z
    .string()
    .optional()
    .refine(v => !v || (!isNaN(Number(v)) && Number(v) > 0), 'Must be a positive number'),
  contactEmail: emailField.optional(),
  statusCode: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Header aliases — case-insensitive, whitespace-trimmed
// Maps common column name variations to canonical field names
// ---------------------------------------------------------------------------

const HEADER_ALIASES: Record<string, string> = {
  // flatNo
  'flatno': 'flatNo',
  'flat no': 'flatNo',
  'flat number': 'flatNo',
  'flat_no': 'flatNo',
  'flat_number': 'flatNo',
  'flat': 'flatNo',
  'unit': 'flatNo',
  'unit no': 'flatNo',
  'unit number': 'flatNo',

  // ownerName
  'ownername': 'ownerName',
  'owner name': 'ownerName',
  'owner_name': 'ownerName',
  'owner': 'ownerName',
  'name': 'ownerName',

  // contactMobile
  'contactmobile': 'contactMobile',
  'contact mobile': 'contactMobile',
  'contact_mobile': 'contactMobile',
  'owner phone': 'contactMobile',
  'mobile': 'contactMobile',
  'phone': 'contactMobile',
  'phone number': 'contactMobile',
  'mobile number': 'contactMobile',
  'contact': 'contactMobile',

  // maintenanceAmount
  'maintenanceamount': 'maintenanceAmount',
  'maintenance amount': 'maintenanceAmount',
  'maintenance_amount': 'maintenanceAmount',
  'maintenance': 'maintenanceAmount',
  'monthly maintenance': 'maintenanceAmount',
  'amount': 'maintenanceAmount',
  'monthly amount': 'maintenanceAmount',

  // contactEmail
  'contactemail': 'contactEmail',
  'contact email': 'contactEmail',
  'contact_email': 'contactEmail',
  'owner email': 'contactEmail',
  'email': 'contactEmail',
  'email address': 'contactEmail',

  // statusCode
  'statuscode': 'statusCode',
  'status code': 'statusCode',
  'status_code': 'statusCode',
  'status': 'statusCode',
  'occupied by': 'statusCode',
};

function normalizeHeader(raw: string): string {
  // Strip decorators like *, (optional), (required), parenthetical suffixes, then trim
  const key = raw
    .replace(/\*/g, '')           // remove asterisks
    .replace(/\(.*?\)/g, '')      // remove anything in parentheses
    .trim()
    .toLowerCase();
  return HEADER_ALIASES[key] ?? key;
}

function normalizeRow(rawRow: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    // Safely coerce to string — xlsx may return numeric cells as numbers even with raw:false
    out[normalizeHeader(k)] = String(v ?? '').trim();
  }
  return out;
}

// ---------------------------------------------------------------------------
// Parse a single row and return errors / valid data
// ---------------------------------------------------------------------------

function validateRow(normalized: Record<string, string>, rowIndex: number, statuses: FlatStatusDto[]): ParsedFlatRow {
  const statusCode = normalized['statusCode'] ? statusCodeOf(normalized['statusCode'], statuses) : undefined;
  if (statusCode && !statuses.some((s) => s.code === statusCode)) {
    return { rowIndex, raw: normalized, isValid: false, errors: { statusCode: `Use ${statuses.map((s) => s.displayName).join(', ')}.` } };
  }
  const rawAmount = normalized['maintenanceAmount']?.trim();

  // Only validate the amount if the user actually provided one.
  // Blank = omit the field entirely so the backend applies its own maintenance config.
  const amountError = rawAmount && (isNaN(Number(rawAmount)) || Number(rawAmount) <= 0)
    ? 'Must be a positive number'
    : null;

  const result = rowSchema.safeParse({
    flatNo: normalized['flatNo'] ?? '',
    ownerName: normalized['ownerName'] ?? '',
    contactMobile: normalized['contactMobile'] ?? '',
    maintenanceAmount: rawAmount || undefined,
    contactEmail: normalized['contactEmail'] || undefined,
    statusCode,
  });

  if (amountError) {
    const errors: Record<string, string> = { maintenanceAmount: amountError };
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as string;
        if (field !== 'maintenanceAmount') errors[field] = issue.message;
      }
    }
    return { rowIndex, raw: normalized, isValid: false, errors };
  }

  if (result.success) {
    const d = result.data;
    return {
      rowIndex,
      raw: normalized,
      isValid: true,
      errors: {},
      data: {
        flatNo: d.flatNo,
        ownerName: d.ownerName,
        contactMobile: d.contactMobile,
        contactEmail: d.contactEmail,
        // Only include if explicitly provided — backend uses its config when absent
        ...(rawAmount ? { maintenanceAmount: Number(rawAmount) } : {}),
        statusCode: d.statusCode ?? 'owner_occupied',
      },
    };
  }

  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as string;
    errors[field] = issue.message;
  }

  return { rowIndex, raw: normalized, isValid: false, errors };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse a CSV or Excel file and validate every data row.
 * Skips completely empty rows.
 * When Maintenance Amount is blank, the field is omitted from the payload
 * and the backend applies its own society maintenance config.
 */
export async function parseImportFile(file: File, statuses: FlatStatusDto[]): Promise<ParsedFlatRow[]> {
  const ext = file.name.split('.').pop()?.toLowerCase();

  let rawRows: Record<string, string>[];

  if (ext === 'csv') {
    rawRows = await parseCsv(file);
  } else if (ext === 'xlsx') {
    rawRows = await parseExcel(file);
  } else {
    throw new Error(ext === 'xls' ? 'This is an old Excel file. In Excel choose Save As, then Excel Workbook (.xlsx).' : 'Choose an Excel (.xlsx) or .csv file.');
  }

  // Leave out empty rows, and the notes that start with # in the older template.
  const nonEmpty = rawRows.filter(r => Object.values(r).some(v => String(v ?? '').trim() !== '') && !Object.values(r)[0]?.trim().startsWith('#'));

  return nonEmpty.map((row, idx) => validateRow(normalizeRow(row), idx, statuses));
}

function parseCsv(file: File): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false, // keep all values as strings
      complete: result => resolve(result.data as Record<string, string>[]),
      error: err => reject(new Error(err.message)),
    });
  });
}

async function parseExcel(file: File): Promise<Record<string, string>[]> {
  let sheet: string[][];
  try {
    sheet = await readExcel(file);
  } catch {
    throw new Error('This Excel file could not be read. Open it in Excel, save it again as .xlsx and try again.');
  }
  // The headings can be below a title, so start from the row that has a flat number heading.
  const top = sheet.findIndex((row) => row.some((cell) => normalizeHeader(cell) === 'flatNo'));
  if (top < 0) throw new Error('No "Flat No" heading found on the first sheet. Download the template to see the headings.');
  return sheet.slice(top + 1).map((row) => Object.fromEntries(sheet[top].map((heading, i) => [heading, row[i] ?? ''])));
}
