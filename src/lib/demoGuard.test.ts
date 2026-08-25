import { describe, expect, it } from "vitest";
import { assertDemoTradingAllowed, isDemoAccount, isDemoLoginId } from "./demoGuard";
import type { AuthorizeInfo } from "./types";

function auth(partial: Partial<AuthorizeInfo>): AuthorizeInfo {
  return {
    loginid: "VRTC0001",
    currency: "USD",
    balance: 1000,
    is_virtual: 1,
    ...partial,
  };
}

describe("demoGuard", () => {
  it("acepta logins virtuales típicos", () => {
    expect(isDemoLoginId("VRTC123")).toBe(true);
    expect(isDemoLoginId("VRW456")).toBe(true);
    expect(isDemoLoginId("cr123")).toBe(false);
  });

  it("trata is_virtual=1 como demo aunque el login sea raro", () => {
    expect(isDemoAccount(auth({ loginid: "X999", is_virtual: 1 }))).toBe(true);
  });

  it("bloquea cuentas reales", () => {
    expect(isDemoAccount(auth({ loginid: "CR9001", is_virtual: 0 }))).toBe(false);
    expect(() => assertDemoTradingAllowed(auth({ loginid: "CR9001", is_virtual: 0 }))).toThrow(
      /solo permite operar/,
    );
  });

  it("exige autorización previa", () => {
    expect(() => assertDemoTradingAllowed(null)).toThrow(/Autoriza/);
  });
});
