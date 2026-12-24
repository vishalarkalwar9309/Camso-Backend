'use strict';

/**
 * 1. What this file does:
 *    Enforces safe ownership rules when registering or updating a device FCM token.
 * 2. Overall design:
 *    Allows claiming unclaimed devices, devices owned by the same user, and devices
 *    previously attached to a guest session. Blocks silently hijacking a device row
 *    currently bound to a different registered (non-guest) account.
 * 3. Elements in the file:
 *    - assertDeviceClaimAllowed(existingDevice, incomingUserId): throws ApiError(409) on hijack attempt.
 * 4. Final output of the file:
 *    Exported helper used by devices.repository.js and unit tests.
 */

const ApiError = require('../utils/ApiError');

/**
 * Verifies that `incomingUserId` is permitted to claim or update `existingDevice`.
 *
 * @param {{ user_id?: string|null, is_active?: boolean, user?: { is_guest?: boolean }|null }|null} existingDevice
 * @param {string|null} incomingUserId
 */
function assertDeviceClaimAllowed(existingDevice, incomingUserId) {
  if (!existingDevice) return;
  if (!existingDevice.user_id) return;
  if (existingDevice.is_active === false) return;
  if (existingDevice.user?.is_guest === true) return;
  if (incomingUserId && String(existingDevice.user_id) === String(incomingUserId)) return;

  throw ApiError.conflict(
    'This device is currently registered to another active account. Sign out of the previous account first.',
  );
}

module.exports = {
  assertDeviceClaimAllowed,
};
