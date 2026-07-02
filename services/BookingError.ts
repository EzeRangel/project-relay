export type BookingErrorCode = 'OUTSIDE_BUSINESS_HOURS' | 'SLOT_OVERLAP' | 'SERVICE_UNAVAILABLE';

export class BookingError extends Error {
  readonly code: BookingErrorCode;

  constructor(code: BookingErrorCode, message: string) {
    super(message);
    this.name = 'BookingError';
    this.code = code;
    Object.setPrototypeOf(this, BookingError.prototype);
  }
}
