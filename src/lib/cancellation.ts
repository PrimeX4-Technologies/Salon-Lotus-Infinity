import type { Booking, BusinessSettings } from "../api/types";

export const CANCELLABLE_STATUSES = [
  "requested",
  "pending_advance",
  "confirmed",
];

export const CANCELLATION_BLOCKED_MESSAGE =
  "Online cancellation is no longer available for this appointment. Please contact the salon directly for assistance.";

export interface CancellationState {
  canCancel: boolean;
  /** Last moment the customer can cancel online, when the backend tells us. */
  deadlineAt?: Date;
}

/**
 * Decides whether the customer can still cancel online. Nothing is hardcoded here; it only uses what the backend sends:
 *  1. booking.canCancel === false          -> blocked
 *  2. booking.cancellableUntil             -> blocked after that time
 *  3. settings.booking.cancellationWindowMinutes -> blocked inside that many minutes before the start time
 * If none of these are provided, cancelling is allowed and the backend remains the final check.
 */
export const cancellationState = (
  booking: Booking,
  settings?: BusinessSettings | null,
  now = Date.now(),
): CancellationState => {
  if (
    !CANCELLABLE_STATUSES.includes(booking.status) ||
    booking.canCancel === false
  )
    return { canCancel: false };
  const windowMinutes = settings?.booking?.cancellationWindowMinutes;
  const deadline = booking.cancellableUntil
    ? new Date(booking.cancellableUntil).getTime()
    : windowMinutes !== undefined
      ? new Date(booking.startAt).getTime() - windowMinutes * 60_000
      : undefined;
  if (deadline === undefined || Number.isNaN(deadline))
    return { canCancel: true };
  return { canCancel: now < deadline, deadlineAt: new Date(deadline) };
};

/** True when the backend rejected the cancellation because the deadline passed. */
export const isCancellationWindowError = (message: string): boolean =>
  /cancellation window|no longer available/i.test(message);
