import { BrowserError } from '@/browser/browser-adapter';
import { StorageError } from '@/storage/storage-manager';
import { CoreError } from './errors';

/** Turns any thrown value into text that is safe to show to the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof CoreError || error instanceof StorageError || error instanceof BrowserError) return error.message;
  return 'Something went wrong. Try again.';
}
