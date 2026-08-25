export function money(value: number | undefined, currency = "USD"): string {
  if (value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return `${value.toFixed(2)} ${currency}`;
}

export function formatEpoch(epoch: number | undefined): string {
  if (!epoch) {
    return "—";
  }
  return new Date(epoch * 1000).toLocaleTimeString();
}

export function statusLabel(
  status: string,
  extra?: string,
): string {
  const map: Record<string, string> = {
    disconnected: "Desconectado",
    connecting: "Conectando…",
    connected: "Conectado",
    authorized: "Autorizado",
    error: "Error",
  };
  const base = map[status] ?? status;
  return extra ? `${base} · ${extra}` : base;
}
