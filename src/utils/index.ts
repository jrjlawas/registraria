import { format, isValid, parseISO, differenceInCalendarDays } from 'date-fns';
import type { FirestoreDate } from '@/types';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toJsDate(value: FirestoreDate | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isValid(value) ? value : null;
  if (typeof value === 'string') {
    const parsed = parseISO(value);
    if (isValid(parsed)) return parsed;
    const fallback = new Date(value);
    return isValid(fallback) ? fallback : null;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const d = value.toDate();
    return isValid(d) ? d : null;
  }
  return null;
}

export function formatDate(value: FirestoreDate | undefined, pattern = 'MMM dd, yyyy'): string {
  const date = toJsDate(value);
  return date ? format(date, pattern) : '—';
}

export function formatDateTime(value: FirestoreDate | undefined): string {
  return formatDate(value, 'MMM dd, yyyy h:mm a');
}

export function isOverdue(dateStr: string | undefined | null): boolean {
  if (!dateStr) return false;
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return false;
  return differenceInCalendarDays(parsed, new Date()) < 0;
}

export function daysBetween(start: FirestoreDate | undefined, end: FirestoreDate | undefined): number | null {
  const s = toJsDate(start);
  const e = toJsDate(end);
  if (!s || !e) return null;
  return Math.max(0, differenceInCalendarDays(e, s));
}

export function generateTrackingToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateIdempotencyKey(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildPublicTrackingUrl(trackingToken: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/track/${trackingToken}`;
}

export function isValidHttpUrl(value: string): boolean {
  if (!value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function openSafeExternalUrl(url: string): boolean {
  if (!isValidHttpUrl(url)) return false;
  window.open(url.trim(), '_blank', 'noopener,noreferrer');
  return true;
}

export function buildFullName(
  firstName: string,
  middleName?: string,
  lastName?: string,
  suffix?: string
): string {
  return [firstName, middleName, lastName, suffix]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadCanvasAsPng(canvas: HTMLCanvasElement, filename: string): void {
  const url = canvas.toDataURL('image/png');
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const csv = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ].join('\r\n');
  downloadTextFile(filename, csv, 'text/csv;charset=utf-8;');
}

export function getReadableErrorMessage(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;

  const maybeErr = error as { code?: string; message?: string };
  switch (maybeErr.code) {
    case 'permission-denied':
      return 'You do not have permission to perform this action.';
    case 'unauthenticated':
      return 'Your session has expired. Please sign in again.';
    case 'not-found':
      return 'The requested record could not be found.';
    case 'already-exists':
      return 'A record with this identifier already exists.';
    case 'failed-precondition':
      return 'This query requires a Firestore index or precondition. Please verify your Firestore configuration.';
    case 'unavailable':
      return 'The service is temporarily unavailable. Please check your internet connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In was cancelled before completion.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by the browser. Redirecting to Google Sign-In...';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service.';
    case 'storage/unauthorized':
      return 'You do not have permission to upload or manage this file.';
    case 'storage/object-not-found':
      return 'The requested file does not exist in storage.';
    default:
      return maybeErr.message || fallback;
  }
}

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out as Partial<T>;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
