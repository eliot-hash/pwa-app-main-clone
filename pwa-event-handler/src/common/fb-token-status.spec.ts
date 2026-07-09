import { Status } from "@prisma/client";
import { fbErrorToTokenStatus, fbErrorMessage } from "./fb-token-status";

describe("fbErrorToTokenStatus", () => {
  it("maps OAuth code 190 with expired subcode 463 to expired", () => {
    expect(
      fbErrorToTokenStatus({ error: { code: 190, error_subcode: 463 } }),
    ).toBe(Status.expired);
  });

  it("maps OAuth code 190 with session-invalidated subcode 460 to expired", () => {
    expect(
      fbErrorToTokenStatus({ error: { code: 190, error_subcode: 460 } }),
    ).toBe(Status.expired);
  });

  it("maps OAuth code 190 with any other/no subcode to error", () => {
    expect(fbErrorToTokenStatus({ error: { code: 190, error_subcode: 467 } })).toBe(Status.error);
    expect(fbErrorToTokenStatus({ error: { code: 190 } })).toBe(Status.error);
  });

  it("returns null for non-token errors (bad param, permissions)", () => {
    expect(fbErrorToTokenStatus({ error: { code: 100 } })).toBeNull();
    expect(fbErrorToTokenStatus({ error: { code: 200 } })).toBeNull();
  });

  it("returns null for malformed/empty bodies", () => {
    expect(fbErrorToTokenStatus(null)).toBeNull();
    expect(fbErrorToTokenStatus(undefined)).toBeNull();
    expect(fbErrorToTokenStatus({})).toBeNull();
    expect(fbErrorToTokenStatus({ error: {} })).toBeNull();
  });
});

describe("fbErrorMessage", () => {
  it("combines message with code and subcode", () => {
    expect(
      fbErrorMessage({
        error: { message: "Invalid OAuth access token", code: 190, error_subcode: 463 },
      }),
    ).toBe("Invalid OAuth access token (code 190, subcode 463)");
  });

  it("includes just the code when there is no subcode", () => {
    expect(
      fbErrorMessage({ error: { message: "Invalid OAuth access token", code: 190 } }),
    ).toBe("Invalid OAuth access token (code 190)");
  });

  it("falls back to a generic label for malformed bodies", () => {
    expect(fbErrorMessage(null)).toBe("Facebook rejected the event");
    expect(fbErrorMessage({ error: {} })).toBe("Facebook API error");
  });
});
