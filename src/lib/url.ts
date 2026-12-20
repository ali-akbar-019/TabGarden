/**
 * How TabGarden treats a URL when saving or restoring.
 * - restorable: safe to save and reopen normally
 * - internal: browser pages (about:, chrome:, edge:, ...) that extensions cannot reopen normally
 * - unsupported: parses, but not a scheme we reopen (javascript:, data:, blob:, ...)
 * - invalid: does not parse as a URL
 */
export type UrlKind = 'restorable' | 'internal' | 'unsupported' | 'invalid';

const RESTORABLE = new Set(['http:', 'https:']);
const INTERNAL = new Set([
  'about:',
  'chrome:',
  'chrome-extension:',
  'chrome-untrusted:',
  'edge:',
  'brave:',
  'moz-extension:',
  'view-source:',
  'devtools:',
  'file:',
]);

export function classifyUrl(raw: string): UrlKind {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return 'invalid';
  }
  if (RESTORABLE.has(parsed.protocol)) return 'restorable';
  if (INTERNAL.has(parsed.protocol)) return 'internal';
  return 'unsupported';
}

export function isRestorable(raw: string): boolean {
  return classifyUrl(raw) === 'restorable';
}

export function getDomain(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}
