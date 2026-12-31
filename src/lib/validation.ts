import { z } from 'zod';
import { isConnectionError } from './connection';
import { formatDate } from './utils';

/**
 * Reusable Zod schemas for common form validations
 */

// Password validation - matches backend requirements
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

/** Highest amount the API accepts: ₹1 crore. */
export const MAX_AMOUNT = 10_000_000;

/** The message for a wrong amount, or an empty string. Same rule as the API. */
export function amountError(value: string | number, { zeroAllowed = false } = {}): string {
  const amount = Number(value);
  if (value === '' || Number.isNaN(amount) || amount < 0 || (amount === 0 && !zeroAllowed)) return 'Enter an amount more than ₹0.';
  if (amount > MAX_AMOUNT) return 'The highest amount is ₹1,00,00,000.';
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) return 'Use not more than 2 decimals.';
  return '';
}

/** An amount typed in a form. */
export const amountField = z.string().superRefine((value, ctx) => {
  const message = amountError(value);
  if (message) ctx.addIssue({ code: 'custom', message });
});

/** Removes spaces, dashes and the +91 or 0 in front. */
export const cleanMobile = (value: string) => value.replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');

/** A mobile number that may be left empty. */
export const mobileField = z.string().transform(cleanMobile).refine((v) => !v || /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number.');

/** An email that may be left empty. */
export const emailField = z.string().trim().refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v), 'Enter a valid email address.');

/** The message for a date outside the society's accounts, or an empty string. */
export function dateError(date: string, minDate: string | undefined, today: string): string {
  if (!date) return 'Choose a date.';
  if (date > today) return 'The date cannot be in the future.';
  if (minDate && date < minDate) return `Your accounts start from ${formatDate(minDate)}. Choose that date or later.`;
  return '';
}

/** The API's own message for a failed save. */
export const apiMessage = (error: any, fallback = 'Could not save. Try again.'): string => error?.response?.data?.message || (isConnectionError(error) ? error.message : fallback);

/** True when the API asks "is this the same payment again?". */
export const isPossibleDuplicate = (error: any): boolean => error?.response?.data?.code === 'POSSIBLE_DUPLICATE';

/**
 * Password strength calculator
 */
export function calculatePasswordStrength(password: string): {
  score: number;
  label: 'weak' | 'fair' | 'good' | 'strong' | 'very-strong';
  suggestions: string[];
} {
  let score = 0;
  const suggestions: string[] = [];

  if (password.length >= 8) score++;
  else suggestions.push('Use at least 8 characters');

  if (password.length >= 12) score++;
  if (password.length >= 16) score++;

  if (/[a-z]/.test(password)) score++;
  else suggestions.push('Add lowercase letters');

  if (/[A-Z]/.test(password)) score++;
  else suggestions.push('Add uppercase letters');

  if (/[0-9]/.test(password)) score++;
  else suggestions.push('Add numbers');

  if (/[^A-Za-z0-9]/.test(password)) score++;
  else suggestions.push('Add special characters');

  const labels: Array<'weak' | 'fair' | 'good' | 'strong' | 'very-strong'> = [
    'weak',
    'weak',
    'fair',
    'good',
    'strong',
    'very-strong',
    'very-strong',
    'very-strong',
  ];

  return {
    score: Math.min(score, 7),
    label: labels[score] || 'weak',
    suggestions,
  };
}
