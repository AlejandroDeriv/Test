import { assertDemoTradingAllowed, isDemoAccount } from "./demoGuard";
import { createSimulatorSocket, type SimulatorSocket } from "./simulator";
import type {
  AuthorizeInfo,
  BalanceInfo,
  BoughtContract,
  ConnectionMode,
  ConnectionStatus,
  LogEntry,
  OpenContract,
  PortfolioContract,
  ProposalParams,
  ProposalQuote,
  TickQuote,
} from "./types";
import { buildLiveWsUrl, redactToken } from "./validation";

type Socket = WebSocket | SimulatorSocket;

export interface DerivClientListeners {
  onStatus(status: ConnectionStatus, detail?: string): void;
  onAuthorize(auth: AuthorizeInfo | null): void;
  onTick(tick: TickQuote): void;
  onProposal(proposal: ProposalQuote | null): void;
  onBuy(contract: BoughtContract): void;
  onPortfolio(contracts: PortfolioContract[]): void;
  onOpenContract(contract: OpenContract): void;
  onBalance(balance: BalanceInfo): void;
  onLog(entry: LogEntry): void;
  onError(message: string): void;
}

export class DerivClient {
  private socket: Socket | null = null;
  private reqId = 1;
  private logId = 1;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private auth: AuthorizeInfo | null = null;

  constructor(private readonly listeners: DerivClientListeners) {}

  get authorization(): AuthorizeInfo | null {
    return this.auth;
  }

  connect(options: { mode: ConnectionMode; appId: string; token?: string }): void {
    this.disconnect();
    this.auth = null;
    this.listeners.onAuthorize(null);
    this.listeners.onStatus("connecting");

    if (options.mode === "simulator") {
      this.socket = createSimulatorSocket();
    } else {
      this.socket = new WebSocket(buildLiveWsUrl(options.appId));
    }

    this.socket.addEventListener("open", () => {
      this.listeners.onStatus("connected", options.mode === "simulator" ? "simulador" : "Deriv");
      this.startPing();
      if (options.token) {
        this.send({ authorize: options.token });
      }
    });
    this.socket.addEventListener("message", (event) => {
      if (!event.data) {
        return;
      }
      this.handleMessage(String(event.data));
    });
    this.socket.addEventListener("error", () => {
      this.listeners.onStatus("error", "Fallo de WebSocket");
      this.listeners.onError(
        options.mode === "live"
          ? "No se pudo conectar a Deriv. Comprueba red, App ID y que ws.derivws.com esté permitido."
          : "Fallo en el simulador local.",
      );
    });
    this.socket.addEventListener("close", () => {
      this.stopPing();
      this.listeners.onStatus("disconnected");
    });
  }

  disconnect(): void {
    this.stopPing();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.auth = null;
    this.listeners.onAuthorize(null);
    this.listeners.onStatus("disconnected");
  }

  ping(): void {
    this.send({ ping: 1 });
  }

  time(): void {
    this.send({ time: 1 });
  }

  subscribeTicks(symbol: string): void {
    this.send({ forget_all: "ticks" });
    this.send({ ticks: symbol, subscribe: 1 });
  }

  requestProposal(params: ProposalParams): void {
    this.send({
      proposal: 1,
      amount: params.amount,
      basis: params.basis,
      contract_type: params.contract_type,
      currency: params.currency,
      duration: params.duration,
      duration_unit: params.duration_unit,
      symbol: params.symbol,
    });
  }

  buy(proposalId: string, price: number): void {
    assertDemoTradingAllowed(this.auth);
    this.send({ buy: proposalId, price });
  }

  portfolio(): void {
    assertDemoTradingAllowed(this.auth);
    this.send({ portfolio: 1 });
  }

  sell(contractId: number): void {
    assertDemoTradingAllowed(this.auth);
    this.send({ sell: contractId, price: 0 });
  }

  subscribeBalance(): void {
    assertDemoTradingAllowed(this.auth);
    this.send({ balance: 1, subscribe: 1 });
  }

  subscribeOpenContract(contractId: number): void {
    this.send({ proposal_open_contract: 1, contract_id: contractId, subscribe: 1 });
  }

  private send(payload: Record<string, unknown>): void {
    if (!this.socket || this.socket.readyState !== 1) {
      throw new Error("No hay conexión WebSocket activa.");
    }
    const body = { ...payload, req_id: this.reqId++ };
    this.listeners.onLog({
      id: this.logId++,
      direction: "out",
      at: Date.now(),
      payload: redactToken(body),
    });
    this.socket.send(JSON.stringify(body));
  }

  private handleMessage(raw: string): void {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.listeners.onError("Respuesta JSON inválida.");
      return;
    }
    this.listeners.onLog({
      id: this.logId++,
      direction: "in",
      at: Date.now(),
      payload: redactToken(data),
    });

    const error = data.error as { message?: string } | undefined;
    if (error?.message) {
      this.listeners.onError(error.message);
      return;
    }

    switch (data.msg_type) {
      case "authorize": {
        const auth = data.authorize as AuthorizeInfo;
        this.auth = auth;
        this.listeners.onAuthorize(auth);
        if (!isDemoAccount(auth)) {
          this.listeners.onStatus("authorized", "cuenta real bloqueada");
          this.listeners.onError(
            "La cuenta autorizada no es demo. Esta muestra bloquea compra/venta en cuentas reales.",
          );
          return;
        }
        this.listeners.onStatus("authorized", auth.loginid);
        this.send({ balance: 1, subscribe: 1 });
        this.send({ portfolio: 1 });
        break;
      }
      case "tick":
        this.listeners.onTick(data.tick as TickQuote);
        break;
      case "proposal":
        this.listeners.onProposal(data.proposal as ProposalQuote);
        break;
      case "buy": {
        const bought = data.buy as BoughtContract;
        this.listeners.onBuy(bought);
        this.subscribeOpenContract(bought.contract_id);
        this.send({ portfolio: 1 });
        break;
      }
      case "portfolio": {
        const portfolio = data.portfolio as { contracts?: PortfolioContract[] };
        this.listeners.onPortfolio(portfolio.contracts ?? []);
        break;
      }
      case "proposal_open_contract":
        this.listeners.onOpenContract(data.proposal_open_contract as OpenContract);
        break;
      case "balance":
        this.listeners.onBalance(data.balance as BalanceInfo);
        break;
      case "sell":
        this.send({ portfolio: 1 });
        break;
      default:
        break;
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      try {
        this.ping();
      } catch {
        this.stopPing();
      }
    }, 30000);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
