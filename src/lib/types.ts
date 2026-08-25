export type ConnectionMode = "simulator" | "live";

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "authorized"
  | "error";

export type ContractType = "CALL" | "PUT";

export type DurationUnit = "t" | "s";

export interface DerivError {
  code?: string;
  message: string;
}

export interface AuthorizeInfo {
  loginid: string;
  currency: string;
  balance: number;
  email?: string;
  fullname?: string;
  is_virtual: 0 | 1;
  account_list?: Array<{
    loginid: string;
    is_virtual: 0 | 1;
    currency: string;
  }>;
}

export interface TickQuote {
  symbol: string;
  quote: number;
  epoch: number;
}

export interface ProposalQuote {
  id: string;
  ask_price: number;
  payout: number;
  spot: number;
  longcode: string;
  contract_type: ContractType;
}

export interface BoughtContract {
  contract_id: number;
  buy_price: number;
  payout: number;
  longcode: string;
  transaction_id: number;
}

export interface OpenContract {
  contract_id: number;
  buy_price: number;
  profit: number;
  status: "open" | "sold" | "won" | "lost";
  is_sold: 0 | 1;
  current_spot?: number;
  entry_spot?: number;
  contract_type?: ContractType;
  symbol?: string;
}

export interface PortfolioContract {
  contract_id: number;
  buy_price: number;
  payout: number;
  longcode: string;
  symbol?: string;
  contract_type?: string;
}

export interface BalanceInfo {
  balance: number;
  currency: string;
  loginid?: string;
}

export interface LogEntry {
  id: number;
  direction: "out" | "in";
  at: number;
  payload: unknown;
}

export interface ProposalParams {
  amount: number;
  basis: "stake";
  contract_type: ContractType;
  currency: string;
  duration: number;
  duration_unit: DurationUnit;
  symbol: string;
}

export const SYNTHETIC_SYMBOLS = [
  { value: "1HZ100V", label: "Volatility 100 (1s)" },
  { value: "R_100", label: "Volatility 100 Index" },
  { value: "R_75", label: "Volatility 75 Index" },
  { value: "R_50", label: "Volatility 50 Index" },
] as const;

export const DEFAULT_APP_ID = "1089";
export const LIVE_WS_HOST = "ws.derivws.com";
export const LIVE_WS_PATH = "/websockets/v3";
