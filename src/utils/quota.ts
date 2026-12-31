export const QUOTA_EVENT_NAME = 'gmp-quota-exceeded';

export function emitGmpQuotaExceeded(): void {
  window.dispatchEvent(new CustomEvent(QUOTA_EVENT_NAME));
}

export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text =
    typeof err === 'string'
      ? err
      : err instanceof Error
        ? `${err.name} ${err.message}`
        : JSON.stringify(err);
  return (
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    /\b429\b/.test(text)
  );
}
