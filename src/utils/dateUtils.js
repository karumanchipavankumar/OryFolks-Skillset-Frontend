/**
 * Parses backend timestamp strings as UTC (appending 'Z' to naive ISO LocalDateTime strings).
 */
export function parseUTCDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return Number.isNaN(dateStr.getTime()) ? null : dateStr;
  const str = String(dateStr).trim();
  if (!str) return null;
  const normalized =
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str) &&
    !str.endsWith('Z') &&
    !/[+-]\d{2}:?\d{0,2}$/.test(str)
      ? str.replace(' ', 'T') + 'Z'
      : str;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a backend timestamp string in the user's local timezone.
 */
export function formatUTCDateTime(dateStr) {
  const date = parseUTCDate(dateStr);
  if (!date) return '';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/**
 * Returns epoch milliseconds for sorting notifications newest-first.
 */
export function getUTCTimestampMs(dateStr) {
  const date = parseUTCDate(dateStr);
  return date ? date.getTime() : 0;
}
