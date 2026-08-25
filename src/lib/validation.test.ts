import { describe, expect, it } from "vitest";
import {
  buildLiveWsUrl,
  parseAppId,
  parseDuration,
  parseOptionalToken,
  parseStake,
  redactToken,
} from "./validation";

describe("validation", () => {
  it("acepta App IDs numéricos y arma la URL de Deriv", () => {
    expect(parseAppId("1089")).toBe("1089");
    expect(buildLiveWsUrl("1089")).toBe("wss://ws.derivws.com/websockets/v3?app_id=1089");
    expect(() => parseAppId("abc")).toThrow(/App ID/);
    expect(() => buildLiveWsUrl("1089&x=1")).toThrow(/App ID/);
  });

  it("valida tokens y stakes", () => {
    expect(parseOptionalToken("")).toBeUndefined();
    expect(parseOptionalToken("demo-token")).toBe("demo-token");
    expect(() => parseOptionalToken("bad token")).toThrow(/token/);
    expect(parseStake("1.5")).toBe(1.5);
    expect(() => parseStake("0")).toThrow(/stake/);
  });

  it("limita duraciones de la muestra", () => {
    expect(parseDuration("5", "t")).toBe(5);
    expect(() => parseDuration("20", "t")).toThrow(/ticks/);
    expect(parseDuration("15", "s")).toBe(15);
  });

  it("no deja el token en los logs", () => {
    const redacted = redactToken({ authorize: "super-secret-token", nested: { token: "abc" } });
    expect(redacted).toEqual({ authorize: "[redacted]", nested: { token: "[redacted]" } });
  });
});
