import type {
  AuthorizeInfo,
  BalanceInfo,
  BoughtContract,
  OpenContract,
  PortfolioContract,
  ProposalParams,
  ProposalQuote,
  TickQuote,
} from "./types";

interface IncomingMessage {
  req_id?: number;
  [key: string]: unknown;
}

interface SimulatorContract {
  contract_id: number;
  buy_price: number;
  payout: number;
  longcode: string;
  symbol: string;
  contract_type: "CALL" | "PUT";
  entry_spot: number;
  duration_ticks: number;
  ticks_seen: number;
  status: "open" | "won" | "lost";
  profit: number;
}

export interface SimulatorSocket {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: { data?: string }) => void): void;
  removeEventListener(type: string, listener: (event: { data?: string }) => void): void;
}

export class DerivSimulator implements SimulatorSocket {
  readyState = 0;
  private listeners = new Map<string, Set<(event: { data?: string }) => void>>();
  private prices = new Map<string, number>([
    ["1HZ100V", 100],
    ["R_100", 1234.56],
    ["R_75", 890.12],
    ["R_50", 456.78],
  ]);
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private subscriptions = new Set<string>();
  private nextContractId = 1000001;
  private nextProposalSeq = 1;
  private proposals = new Map<string, ProposalQuote & ProposalParams>();
  private contracts = new Map<number, SimulatorContract>();
  private auth: AuthorizeInfo | null = null;
  private balance: BalanceInfo = { balance: 10000, currency: "USD" };

  connect(): void {
    this.readyState = 1;
    this.emitEvent("open", {});
    this.tickTimer = setInterval(() => this.tickLoop(), 400);
  }

  send(data: string): void {
    const msg = JSON.parse(data) as IncomingMessage;
    queueMicrotask(() => this.handle(msg));
  }

  close(): void {
    this.readyState = 3;
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.emitEvent("close", {});
  }

  addEventListener(type: string, listener: (event: { data?: string }) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(
    type: string,
    listener: (event: { data?: string }) => void,
  ): void {
    this.listeners.get(type)?.delete(listener);
  }

  private emitEvent(type: string, event: { data?: string }): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  private reply(payload: Record<string, unknown>): void {
    this.emitEvent("message", { data: JSON.stringify(payload) });
  }

  private handle(msg: IncomingMessage): void {
    if (msg.ping) {
      this.reply({ echo_req: msg, msg_type: "ping", ping: "pong", req_id: msg.req_id });
      return;
    }
    if (msg.time) {
      this.reply({
        echo_req: msg,
        msg_type: "time",
        time: Math.floor(Date.now() / 1000),
        req_id: msg.req_id,
      });
      return;
    }
    if (typeof msg.authorize === "string") {
      this.handleAuthorize(msg);
      return;
    }
    if (msg.balance) {
      this.reply({
        echo_req: msg,
        msg_type: "balance",
        balance: {
          balance: this.balance.balance,
          currency: this.balance.currency,
          loginid: this.auth?.loginid,
        },
        req_id: msg.req_id,
      });
      return;
    }
    if (typeof msg.ticks === "string") {
      this.subscriptions.add(msg.ticks);
      this.emitTick(msg.ticks, msg.req_id);
      return;
    }
    if (msg.forget_all) {
      this.subscriptions.clear();
      this.reply({ echo_req: msg, msg_type: "forget_all", forget_all: [], req_id: msg.req_id });
      return;
    }
    if (msg.proposal) {
      this.handleProposal(msg);
      return;
    }
    if (typeof msg.buy === "string") {
      this.handleBuy(msg);
      return;
    }
    if (msg.portfolio) {
      this.handlePortfolio(msg);
      return;
    }
    if (typeof msg.sell === "number") {
      this.handleSell(msg);
      return;
    }
    if (msg.proposal_open_contract) {
      this.handleOpenContract(msg);
      return;
    }
    this.reply({
      echo_req: msg,
      msg_type: "error",
      error: { code: "UnrecognisedRequest", message: "Solicitud no soportada en el simulador." },
      req_id: msg.req_id,
    });
  }

  private handleAuthorize(msg: IncomingMessage): void {
    const token = String(msg.authorize);
    const forceReal = token.toLowerCase().startsWith("real");
    this.auth = {
      loginid: forceReal ? "CR0001" : "VRTC0001",
      currency: "USD",
      balance: this.balance.balance,
      email: "demo@simulator.local",
      fullname: forceReal ? "Cuenta real (bloqueada)" : "Trader Demo",
      is_virtual: forceReal ? 0 : 1,
      account_list: [
        {
          loginid: forceReal ? "CR0001" : "VRTC0001",
          is_virtual: forceReal ? 0 : 1,
          currency: "USD",
        },
      ],
    };
    this.reply({
      echo_req: { authorize: "[redacted]", req_id: msg.req_id },
      msg_type: "authorize",
      authorize: this.auth,
      req_id: msg.req_id,
    });
  }

  private handleProposal(msg: IncomingMessage): void {
    const symbol = String(msg.symbol ?? "");
    const spot = this.prices.get(symbol) ?? 100;
    const amount = Number(msg.amount);
    const contractType = msg.contract_type === "PUT" ? "PUT" : "CALL";
    const duration = Number(msg.duration);
    const durationUnit = msg.duration_unit === "s" ? "s" : "t";
    const id = `sim-proposal-${this.nextProposalSeq++}`;
    const quote: ProposalQuote = {
      id,
      ask_price: amount,
      payout: Number((amount * 1.85).toFixed(2)),
      spot,
      longcode: `${contractType} ${symbol} ${duration}${durationUnit} stake ${amount}`,
      contract_type: contractType,
    };
    this.proposals.set(id, {
      ...quote,
      amount,
      basis: "stake",
      currency: String(msg.currency ?? "USD"),
      duration,
      duration_unit: durationUnit,
      symbol,
    });
    this.reply({
      echo_req: msg,
      msg_type: "proposal",
      proposal: quote,
      req_id: msg.req_id,
    });
  }

  private handleBuy(msg: IncomingMessage): void {
    if (!this.auth || this.auth.is_virtual !== 1) {
      this.reply({
        echo_req: msg,
        msg_type: "buy",
        error: {
          code: "DemoOnly",
          message: "El simulador solo compra si la cuenta es virtual.",
        },
        req_id: msg.req_id,
      });
      return;
    }
    const proposalId = String(msg.buy);
    const proposal = this.proposals.get(proposalId);
    if (!proposal) {
      this.reply({
        echo_req: msg,
        msg_type: "buy",
        error: { code: "InvalidProposal", message: "Proposal expirada o inválida." },
        req_id: msg.req_id,
      });
      return;
    }
    this.proposals.delete(proposalId);
    this.balance.balance = Number((this.balance.balance - proposal.ask_price).toFixed(2));
    const durationTicks =
      proposal.duration_unit === "t" ? proposal.duration : Math.max(1, Math.round(proposal.duration / 2));
    const contract: SimulatorContract = {
      contract_id: this.nextContractId++,
      buy_price: proposal.ask_price,
      payout: proposal.payout,
      longcode: proposal.longcode,
      symbol: proposal.symbol,
      contract_type: proposal.contract_type,
      entry_spot: proposal.spot,
      duration_ticks: durationTicks,
      ticks_seen: 0,
      status: "open",
      profit: -proposal.ask_price,
    };
    this.contracts.set(contract.contract_id, contract);
    const bought: BoughtContract = {
      contract_id: contract.contract_id,
      buy_price: contract.buy_price,
      payout: contract.payout,
      longcode: contract.longcode,
      transaction_id: contract.contract_id + 50,
    };
    this.reply({
      echo_req: msg,
      msg_type: "buy",
      buy: bought,
      req_id: msg.req_id,
    });
    this.reply({
      echo_req: { balance: 1 },
      msg_type: "balance",
      balance: {
        balance: this.balance.balance,
        currency: this.balance.currency,
        loginid: this.auth.loginid,
      },
    });
  }

  private handlePortfolio(msg: IncomingMessage): void {
    const contracts: PortfolioContract[] = [...this.contracts.values()]
      .filter((c) => c.status === "open")
      .map((c) => ({
        contract_id: c.contract_id,
        buy_price: c.buy_price,
        payout: c.payout,
        longcode: c.longcode,
        symbol: c.symbol,
        contract_type: c.contract_type,
      }));
    this.reply({
      echo_req: msg,
      msg_type: "portfolio",
      portfolio: { contracts },
      req_id: msg.req_id,
    });
  }

  private handleSell(msg: IncomingMessage): void {
    const id = Number(msg.sell);
    const contract = this.contracts.get(id);
    if (!contract || contract.status !== "open") {
      this.reply({
        echo_req: msg,
        msg_type: "sell",
        error: { code: "InvalidContract", message: "No hay contrato abierto con ese ID." },
        req_id: msg.req_id,
      });
      return;
    }
    const refund = Number((contract.buy_price * 0.85).toFixed(2));
    contract.status = "lost";
    contract.profit = Number((refund - contract.buy_price).toFixed(2));
    this.balance.balance = Number((this.balance.balance + refund).toFixed(2));
    this.reply({
      echo_req: msg,
      msg_type: "sell",
      sell: {
        sold_for: refund,
        contract_id: id,
        transaction_id: id + 90,
      },
      req_id: msg.req_id,
    });
  }

  private handleOpenContract(msg: IncomingMessage): void {
    const id = Number(msg.contract_id);
    const contract = this.contracts.get(id);
    if (!contract) {
      this.reply({
        echo_req: msg,
        msg_type: "proposal_open_contract",
        error: { code: "InvalidContract", message: "Contrato no encontrado." },
        req_id: msg.req_id,
      });
      return;
    }
    this.reply({
      echo_req: msg,
      msg_type: "proposal_open_contract",
      proposal_open_contract: this.toOpenContract(contract),
      req_id: msg.req_id,
    });
  }

  private toOpenContract(contract: SimulatorContract): OpenContract {
    const current = this.prices.get(contract.symbol) ?? contract.entry_spot;
    return {
      contract_id: contract.contract_id,
      buy_price: contract.buy_price,
      profit: contract.profit,
      status: contract.status === "open" ? "open" : contract.status,
      is_sold: contract.status === "open" ? 0 : 1,
      current_spot: current,
      entry_spot: contract.entry_spot,
      contract_type: contract.contract_type,
      symbol: contract.symbol,
    };
  }

  private tickLoop(): void {
    for (const [symbol, price] of this.prices) {
      const step = (Math.random() - 0.5) * 0.8;
      this.prices.set(symbol, Number((price + step).toFixed(4)));
    }
    for (const symbol of this.subscriptions) {
      this.emitTick(symbol);
    }
    this.advanceContracts();
  }

  private emitTick(symbol: string, reqId?: number): void {
    const quote = this.prices.get(symbol);
    if (quote === undefined) {
      this.reply({
        echo_req: { ticks: symbol },
        msg_type: "ticks",
        error: { code: "InvalidSymbol", message: `Símbolo desconocido: ${symbol}` },
        req_id: reqId,
      });
      return;
    }
    const tick: TickQuote = {
      symbol,
      quote,
      epoch: Math.floor(Date.now() / 1000),
    };
    this.reply({
      echo_req: { ticks: symbol, subscribe: 1 },
      msg_type: "tick",
      tick,
      req_id: reqId,
    });
  }

  private advanceContracts(): void {
    for (const contract of this.contracts.values()) {
      if (contract.status !== "open") {
        continue;
      }
      contract.ticks_seen += 1;
      if (contract.ticks_seen < contract.duration_ticks) {
        continue;
      }
      const exit = this.prices.get(contract.symbol) ?? contract.entry_spot;
      const won =
        contract.contract_type === "CALL"
          ? exit > contract.entry_spot
          : exit < contract.entry_spot;
      contract.status = won ? "won" : "lost";
      const credit = won ? contract.payout : 0;
      contract.profit = Number((credit - contract.buy_price).toFixed(2));
      this.balance.balance = Number((this.balance.balance + credit).toFixed(2));
      this.reply({
        echo_req: { proposal_open_contract: 1, contract_id: contract.contract_id },
        msg_type: "proposal_open_contract",
        proposal_open_contract: this.toOpenContract(contract),
      });
      this.reply({
        echo_req: { balance: 1 },
        msg_type: "balance",
        balance: {
          balance: this.balance.balance,
          currency: this.balance.currency,
          loginid: this.auth?.loginid,
        },
      });
    }
  }
}

export function createSimulatorSocket(): DerivSimulator {
  const socket = new DerivSimulator();
  queueMicrotask(() => socket.connect());
  return socket;
}
