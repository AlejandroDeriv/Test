const APP_ID_PATTERN = /^\d{1,10}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

export function parseAppId(raw: string): string {
  const value = raw.trim();
  if (!APP_ID_PATTERN.test(value)) {
    throw new Error("El App ID debe ser un número de 1 a 10 dígitos.");
  }
  return value;
}

export function parseOptionalToken(raw: string): string | undefined {
  const value = raw.trim();
  if (!value) {
    return undefined;
  }
  if (!TOKEN_PATTERN.test(value)) {
    throw new Error(
      "El token solo puede contener letras, números, punto, guion o guion bajo (8-128 caracteres).",
    );
  }
  return value;
}

export function parseStake(raw: string): number {
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0.35 || amount > 50) {
    throw new Error("El stake debe estar entre 0.35 y 50.");
  }
  return Number(amount.toFixed(2));
}

export function parseDuration(raw: string, unit: "t" | "s"): number {
  const duration = Number(raw);
  if (!Number.isInteger(duration)) {
    throw new Error("La duración debe ser un entero.");
  }
  if (unit === "t" && (duration < 1 || duration > 10)) {
    throw new Error("En ticks, la duración debe estar entre 1 y 10.");
  }
  if (unit === "s" && (duration < 15 || duration > 60)) {
    throw new Error("En segundos, la duración debe estar entre 15 y 60.");
  }
  return duration;
}

export function buildLiveWsUrl(appId: string): string {
  const safeAppId = parseAppId(appId);
  return `wss://ws.derivws.com/websockets/v3?app_id=${safeAppId}`;
}

export function redactToken(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") {
    return payload;
  }
  if (Array.isArray(payload)) {
    return payload.map(redactToken);
  }
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (key === "authorize" && typeof value === "string") {
      copy[key] = "[redacted]";
    } else if (key === "token" && typeof value === "string") {
      copy[key] = "[redacted]";
    } else {
      copy[key] = redactToken(value);
    }
  }
  return copy;
}
