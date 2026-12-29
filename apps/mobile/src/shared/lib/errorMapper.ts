import { ErrorCodes } from '@molk/contracts';
import { ApiClientError } from '@molk/api-client';
import { td } from '@molk/i18n';

const KNOWN_CODE_KEY_MAP = new Map<string, string>([
  [ErrorCodes.NetworkError, 'errors.codes.NETWORK_ERROR'],
  [ErrorCodes.Unauthorized, 'errors.codes.UNAUTHORIZED'],
  [ErrorCodes.GuestAccountRequired, 'errors.codes.GUEST_ACCOUNT_REQUIRED'],
  [ErrorCodes.InsufficientFunds, 'errors.codes.INSUFFICIENT_FUNDS'],
  [ErrorCodes.InvalidReceipt, 'errors.codes.INVALID_RECEIPT'],
  [ErrorCodes.RateLimited, 'errors.codes.RATE_LIMITED'],
  [ErrorCodes.NotFound, 'errors.codes.NOT_FOUND'],
  [ErrorCodes.Conflict, 'errors.codes.CONFLICT'],
  [ErrorCodes.ValidationFailed, 'errors.codes.VALIDATION_FAILED'],
  [ErrorCodes.ServerError, 'errors.codes.SERVER_ERROR'],
  [ErrorCodes.Unknown, 'errors.codes.UNKNOWN_ERROR']
]);

/**
 * Maps server errorCode (never raw server Persian text) to a localized @molk/i18n message.
 */
export function mapErrorToMessage(error: unknown, fallbackKey = 'errors.requestFailed'): string {
  if (error instanceof ApiClientError) {
    const mappedKey = KNOWN_CODE_KEY_MAP.get(error.errorCode);
    if (mappedKey) return td(mappedKey);
    return td(error.fallbackKey, undefined, td(fallbackKey));
  }
  if (typeof error === 'string' && KNOWN_CODE_KEY_MAP.has(error)) {
    return td(KNOWN_CODE_KEY_MAP.get(error) ?? fallbackKey);
  }
  return td(fallbackKey);
}
