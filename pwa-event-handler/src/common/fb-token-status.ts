import { Status } from "@prisma/client";

// Facebook Graph API returns OAuthException with code 190 for access-token level
// problems. The error_subcode disambiguates an expired/invalidated token from a
// generally invalid/revoked one.
const FB_OAUTH_ERROR_CODE = 190;
// 463 — token expired; 460 — session invalidated (password change / logout).
const FB_EXPIRED_SUBCODES = new Set<number>([463, 460]);

interface FbErrorBody {
  error?: {
    code?: number;
    error_subcode?: number;
  };
}

/**
 * Maps a Facebook CAPI error response body to a pixel-token health status.
 *
 * Only token-level (OAuth, code 190) errors drive the status — transient
 * network/timeout or payload (bad param) errors return `null` so a healthy
 * token is never flapped into `error` by an unrelated failure.
 */
export const fbErrorToTokenStatus = (body: unknown): Status | null => {
  const err = (body as FbErrorBody)?.error;
  if (!err || err.code !== FB_OAUTH_ERROR_CODE) return null;

  return err.error_subcode && FB_EXPIRED_SUBCODES.has(err.error_subcode)
    ? Status.expired
    : Status.error;
};
