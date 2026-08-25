import { afterEach, describe, expect, it, vi } from "vitest";
import { DerivClient } from "./derivClient";
import type {
  AuthorizeInfo,
  BalanceInfo,
  BoughtContract,
  OpenContract,
  PortfolioContract,
  ProposalQuote,
  TickQuote,
} from "./types";

describe("DerivClient + simulador", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("autoriza una cuenta demo, cotiza y compra", async () => {
    const ticks: TickQuote[] = [];
    const proposals: ProposalQuote[] = [];
    const buys: BoughtContract[] = [];
    const portfolios: PortfolioContract[][] = [];
    const opens: OpenContract[] = [];
    const balances: BalanceInfo[] = [];
    let auth: AuthorizeInfo | null = null;
    const errors: string[] = [];

    const client = new DerivClient({
      onStatus() {},
      onAuthorize: (value) => {
        auth = value;
      },
      onTick: (tick) => ticks.push(tick),
      onProposal: (proposal) => {
        if (proposal) {
          proposals.push(proposal);
        }
      },
      onBuy: (contract) => buys.push(contract),
      onPortfolio: (list) => portfolios.push(list),
      onOpenContract: (contract) => opens.push(contract),
      onBalance: (balance) => balances.push(balance),
      onLog() {},
      onError: (message) => errors.push(message),
    });

    client.connect({ mode: "simulator", appId: "1089", token: "demo-token" });
    await waitFor(() => auth?.loginid === "VRTC0001");
    expect(auth).toMatchObject({ loginid: "VRTC0001", is_virtual: 1 });
    expect(errors).toEqual([]);

    client.subscribeTicks("1HZ100V");
    await waitFor(() => ticks.some((t) => t.symbol === "1HZ100V"));

    client.requestProposal({
      amount: 1,
      basis: "stake",
      contract_type: "CALL",
      currency: "USD",
      duration: 2,
      duration_unit: "t",
      symbol: "1HZ100V",
    });
    await waitFor(() => proposals.length > 0);
    const quote = proposals[0];
    expect(quote.ask_price).toBe(1);
    expect(quote.payout).toBeGreaterThan(1);

    client.buy(quote.id, quote.ask_price);
    await waitFor(() => buys.length > 0);
    expect(buys[0].contract_id).toBeGreaterThan(0);
    await waitFor(() => portfolios.some((list) => list.length > 0));
    expect(balances.at(-1)?.balance).toBeLessThan(10000);

    client.disconnect();
  });

  it("bloquea compra si el token simula una cuenta real", async () => {
    let auth: AuthorizeInfo | null = null;
    const errors: string[] = [];
    const client = new DerivClient({
      onStatus() {},
      onAuthorize: (value) => {
        auth = value;
      },
      onTick() {},
      onProposal() {},
      onBuy() {},
      onPortfolio() {},
      onOpenContract() {},
      onBalance() {},
      onLog() {},
      onError: (message) => errors.push(message),
    });

    client.connect({ mode: "simulator", appId: "1089", token: "real-token" });
    await waitFor(() => auth?.loginid === "CR0001");
    expect(errors.some((msg) => /no es demo/.test(msg))).toBe(true);
    expect(() =>
      client.buy("whatever", 1),
    ).toThrow(/solo permite operar con cuentas demo/);
    client.disconnect();
  });
});

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timeout esperando condición");
}
