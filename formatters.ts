import type { ExamStatus, ExamType, MarkStatus, ResultPublicationStatus } from '../types/database';

/**
 * Formats an ISO date or timestamp into DD-MM-YYYY using Asia/Dhaka timezone.
 */
export function formatDateBD(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);

  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}-${month}-${year}`;
}

/**
 * Formats date and time in Asia/Dhaka as DD-MM-YYYY, HH:MM
 */
export function formatDateTimeBD(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';

  const formattedDate = formatDateBD(date);
  const formattedTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${formattedDate}, ${formattedTime}`;
}

export function formatCurrencyBDT(amount: number, symbol = '৳'): string {
  return `${symbol} ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  weekly: 'সাপ্তাহিক পরীক্ষা',
  first_term: 'প্রথম সাময়িক পরীক্ষা',
  second_term: 'দ্বিতীয় সাময়িক পরীক্ষা',
  annual: 'বার্ষিক পরীক্ষা',
  other: 'অন্যান্য পরীক্ষা',
};

export const EXAM_STATUS_LABELS: Record<ExamStatus, string> = {
  draft: 'খসড়া',
  ongoing: 'চলমান',
  completed: 'সম্পন্ন',
  inactive: 'নিষ্ক্রিয়',
};

export const RESULT_STATUS_LABELS: Record<ResultPublicationStatus, string> = {
  unpublished: 'অপ্রকাশিত',
  pending_approval: 'অনুমোদনের অপেক্ষায়',
  published: 'প্রকাশিত',
};

export const MARK_STATUS_LABELS: Record<MarkStatus, string> = {
  draft: 'খসড়া',
  submitted: 'জমাকৃত',
  approved: 'অনুমোদিত',
  locked: 'লককৃত',
};

/**
 * Validates image URLs safely to block javascript: and unsafe schemes.
 */
export function sanitizeImageUrl(url: string | null | undefined, fallback: string): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

/**
 * Exports rows to UTF-8 BOM CSV so Excel opens Bengali Unicode accurately.
 */
export function downloadCsvWithBom(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * RFC-4180 compliant CSV parser for student bulk import.
 */
export function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(current.trim());
      current = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(current.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      current = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(current.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      current = '';
    } else {
      current += ch;
    }
  }

  if (current !== '' || row.length > 0) {
    row.push(current.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  return rows;
}
