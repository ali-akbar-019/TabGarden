export type CoreErrorCode = 'validation' | 'not_found';

/** Errors with messages that are safe to show to the user as they are. */
export class CoreError extends Error {
  constructor(
    public readonly code: CoreErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CoreError';
  }
}

export const validation = (message: string) => new CoreError('validation', message);
export const notFound = (what: string) => new CoreError('not_found', `That ${what} no longer exists.`);
