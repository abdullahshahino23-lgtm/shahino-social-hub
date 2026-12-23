import type { Platform } from "./types";

export const PLATFORMS: Platform[] = [
  "snapchat", "tiktok", "instagram",
  "facebook", "youtube", "other",
];
export const SLOTS_PER_PLATFORM = 5;

export function accountSlotPath(
  clientId: string,
  platform: Platform,
  slot: 1 | 2 | 3 | 4 | 5
) {
  return `clients/${clientId}/socialAccounts/${platform}_${slot}`;
}

/**
 * This is a UI helper only. The same constraints MUST be enforced in a
 * trusted Cloud Function using a Firestore transaction.
 */
export function validateSlot(slot: number): asserts slot is 1 | 2 | 3 | 4 | 5 {
  if (!Number.isInteger(slot) || slot < 1 || slot > SLOTS_PER_PLATFORM) {
    throw new Error("Each platform supports slots 1 through 5 per client.");
  }
}
