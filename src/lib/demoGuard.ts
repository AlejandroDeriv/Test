import type { AuthorizeInfo } from "./types";

const DEMO_LOGIN_PREFIXES = ["VRTC", "VRW", "VRT", "VR"];

export function isDemoLoginId(loginid: string | undefined): boolean {
  if (!loginid) {
    return false;
  }
  const id = loginid.trim().toUpperCase();
  return DEMO_LOGIN_PREFIXES.some((prefix) => id.startsWith(prefix));
}

export function isDemoAccount(auth: AuthorizeInfo | null): boolean {
  if (!auth) {
    return false;
  }
  if (auth.is_virtual === 1) {
    return true;
  }
  return isDemoLoginId(auth.loginid);
}

export function assertDemoTradingAllowed(auth: AuthorizeInfo | null): void {
  if (!auth) {
    throw new Error("Autoriza una cuenta demo antes de operar.");
  }
  if (!isDemoAccount(auth)) {
    throw new Error(
      "Esta app de muestra solo permite operar con cuentas demo/virtuales.",
    );
  }
}
