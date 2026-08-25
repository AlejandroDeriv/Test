import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { DerivClient } from "./lib/derivClient";
import { isDemoAccount } from "./lib/demoGuard";
import { formatEpoch, money, statusLabel } from "./lib/format";
import {
  DEFAULT_APP_ID,
  SYNTHETIC_SYMBOLS,
  type AuthorizeInfo,
  type BalanceInfo,
  type BoughtContract,
  type ConnectionMode,
  type ConnectionStatus,
  type ContractType,
  type DurationUnit,
  type LogEntry,
  type OpenContract,
  type PortfolioContract,
  type ProposalQuote,
  type TickQuote,
} from "./lib/types";
import { parseAppId, parseDuration, parseOptionalToken, parseStake } from "./lib/validation";

export default function App() {
  const [mode, setMode] = useState<ConnectionMode>("simulator");
  const [appId, setAppId] = useState(DEFAULT_APP_ID);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const [statusDetail, setStatusDetail] = useState<string | undefined>();
  const [auth, setAuth] = useState<AuthorizeInfo | null>(null);
  const [balance, setBalance] = useState<BalanceInfo | null>(null);
  const [symbol, setSymbol] = useState("1HZ100V");
  const [tick, setTick] = useState<TickQuote | null>(null);
  const [contractType, setContractType] = useState<ContractType>("CALL");
  const [durationUnit, setDurationUnit] = useState<DurationUnit>("t");
  const [duration, setDuration] = useState("5");
  const [stake, setStake] = useState("1");
  const [proposal, setProposal] = useState<ProposalQuote | null>(null);
  const [lastBuy, setLastBuy] = useState<BoughtContract | null>(null);
  const [openContract, setOpenContract] = useState<OpenContract | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioContract[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clientRef = useRef<DerivClient | null>(null);
  const connected = status === "connected" || status === "authorized";
  const demoOk = isDemoAccount(auth);

  const client = useMemo(() => {
    return new DerivClient({
      onStatus(next, detail) {
        setStatus(next);
        setStatusDetail(detail);
        if (next === "connecting" || next === "disconnected") {
          setAuth(null);
          setBalance(null);
          setTick(null);
          setProposal(null);
          setLastBuy(null);
          setOpenContract(null);
          setPortfolio([]);
          setNotice(null);
          setError(null);
        }
      },
      onAuthorize: setAuth,
      onTick: setTick,
      onProposal: setProposal,
      onBuy(contract) {
        setLastBuy(contract);
        setNotice(`Contrato comprado: ${contract.contract_id}`);
      },
      onPortfolio: setPortfolio,
      onOpenContract: setOpenContract,
      onBalance: setBalance,
      onLog(entry) {
        setLogs((prev) => [entry, ...prev].slice(0, 80));
      },
      onError: setError,
    });
  }, []);

  useEffect(() => {
    clientRef.current = client;
    return () => client.disconnect();
  }, [client]);

  function runSafe(action: () => void) {
    try {
      setError(null);
      action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    }
  }

  function handleConnect(event: FormEvent) {
    event.preventDefault();
    runSafe(() => {
      const parsedAppId = parseAppId(appId);
      const parsedToken = parseOptionalToken(token);
      if (mode === "live" && !parsedToken) {
        setNotice("Conectado en modo público: ticks sí, compra no, hasta autorizar un token demo.");
      }
      client.connect({ mode, appId: parsedAppId, token: parsedToken });
    });
  }

  function handleSubscribe() {
    runSafe(() => client.subscribeTicks(symbol));
  }

  function handleProposal() {
    runSafe(() => {
      const amount = parseStake(stake);
      const dur = parseDuration(duration, durationUnit);
      client.requestProposal({
        amount,
        basis: "stake",
        contract_type: contractType,
        currency: auth?.currency ?? "USD",
        duration: dur,
        duration_unit: durationUnit,
        symbol,
      });
    });
  }

  function handleBuy() {
    runSafe(() => {
      if (!proposal) {
        throw new Error("Pide primero una cotización.");
      }
      client.buy(proposal.id, proposal.ask_price);
    });
  }

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">Muestra · Deriv WebSocket API</p>
          <h1>Consola demo de Deriv</h1>
          <p className="lede">
            Conecta al simulador local o a Deriv en vivo. Las compras solo se permiten en
            cuentas virtuales/demo.
          </p>
        </div>
        <div className={`pill pill-${status}`}>
          {statusLabel(status, statusDetail)}
        </div>
      </header>

      {error ? <div className="banner error">{error}</div> : null}
      {notice ? <div className="banner info">{notice}</div> : null}

      <section className="card">
        <h2>1. Conexión</h2>
        <form className="grid" onSubmit={handleConnect}>
          <label>
            Modo
            <select value={mode} onChange={(e) => setMode(e.target.value as ConnectionMode)}>
              <option value="simulator">Simulador local (sin red)</option>
              <option value="live">Deriv en vivo (cuenta demo)</option>
            </select>
          </label>
          <label>
            App ID
            <input
              value={appId}
              onChange={(e) => setAppId(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="wide">
            Token API (opcional en público; obligatorio para operar)
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={mode === "simulator" ? "demo-token o real-token para probar el bloqueo" : "Pega un token demo"}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <div className="actions">
            <button type="submit" className="primary" disabled={status === "connecting"}>
              Conectar
            </button>
            <button type="button" onClick={() => client.disconnect()} disabled={!connected && status !== "connecting"}>
              Desconectar
            </button>
            <button type="button" onClick={() => runSafe(() => client.ping())} disabled={!connected}>
              Ping
            </button>
            <button type="button" onClick={() => runSafe(() => client.time())} disabled={!connected}>
              Hora servidor
            </button>
          </div>
        </form>
        <p className="hint">
          {mode === "simulator"
            ? "En el simulador, cualquier token válido autoriza VRTC0001. Un token que empiece por “real” simula una cuenta real y bloquea la compra."
            : "App ID 1089 es el playground público de Deriv. Crea un token demo en app.deriv.com → Cuenta → Token API (alcances Read y Trade)."}
        </p>
        {auth ? (
          <dl className="meta">
            <div>
              <dt>Login</dt>
              <dd>{auth.loginid}</dd>
            </div>
            <div>
              <dt>Tipo</dt>
              <dd>{demoOk ? "Demo / virtual" : "Real (operaciones bloqueadas)"}</dd>
            </div>
            <div>
              <dt>Saldo</dt>
              <dd>{money(balance?.balance ?? auth.balance, balance?.currency ?? auth.currency)}</dd>
            </div>
          </dl>
        ) : (
          <p className="hint">Sin autorización: puedes pedir ticks públicos, no comprar.</p>
        )}
      </section>

      <div className="split">
        <section className="card">
          <h2>2. Mercado</h2>
          <div className="grid">
            <label>
              Símbolo sintético
              <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
                {SYNTHETIC_SYMBOLS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button type="button" className="primary" onClick={handleSubscribe} disabled={!connected}>
                Suscribir ticks
              </button>
            </div>
          </div>
          <div className="quote">
            <span className="quote-symbol">{tick?.symbol ?? symbol}</span>
            <strong>{tick ? tick.quote.toFixed(4) : "—"}</strong>
            <span>{formatEpoch(tick?.epoch)}</span>
          </div>
        </section>

        <section className="card">
          <h2>3. Rise / Fall</h2>
          <div className="grid">
            <label>
              Dirección
              <select value={contractType} onChange={(e) => setContractType(e.target.value as ContractType)}>
                <option value="CALL">Rise (CALL)</option>
                <option value="PUT">Fall (PUT)</option>
              </select>
            </label>
            <label>
              Unidad
              <select value={durationUnit} onChange={(e) => setDurationUnit(e.target.value as DurationUnit)}>
                <option value="t">Ticks (1–10)</option>
                <option value="s">Segundos (15–60)</option>
              </select>
            </label>
            <label>
              Duración
              <input value={duration} onChange={(e) => setDuration(e.target.value)} inputMode="numeric" />
            </label>
            <label>
              Stake
              <input value={stake} onChange={(e) => setStake(e.target.value)} inputMode="decimal" />
            </label>
            <div className="actions">
              <button type="button" onClick={handleProposal} disabled={!connected}>
                Cotizar
              </button>
              <button type="button" className="primary" onClick={handleBuy} disabled={!demoOk || !proposal}>
                Comprar (solo demo)
              </button>
            </div>
          </div>
          {proposal ? (
            <dl className="meta">
              <div>
                <dt>Ask</dt>
                <dd>{money(proposal.ask_price, auth?.currency ?? "USD")}</dd>
              </div>
              <div>
                <dt>Payout</dt>
                <dd>{money(proposal.payout, auth?.currency ?? "USD")}</dd>
              </div>
              <div>
                <dt>Spot</dt>
                <dd>{proposal.spot.toFixed(4)}</dd>
              </div>
            </dl>
          ) : (
            <p className="hint">Pide una cotización antes de comprar.</p>
          )}
          {openContract ? (
            <p className="hint">
              Contrato {openContract.contract_id}: {openContract.status} · P/L{" "}
              {money(openContract.profit, auth?.currency ?? "USD")}
            </p>
          ) : null}
          {lastBuy ? (
            <p className="hint">Última compra {lastBuy.contract_id} · {lastBuy.longcode}</p>
          ) : null}
        </section>
      </div>

      <section className="card">
        <div className="row">
          <h2>4. Portafolio</h2>
          <button type="button" onClick={() => runSafe(() => client.portfolio())} disabled={!demoOk}>
            Actualizar
          </button>
        </div>
        {portfolio.length === 0 ? (
          <p className="hint">No hay contratos abiertos.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Detalle</th>
                <th>Precio</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {portfolio.map((item) => (
                <tr key={item.contract_id}>
                  <td>{item.contract_id}</td>
                  <td>{item.longcode}</td>
                  <td>{money(item.buy_price, auth?.currency ?? "USD")}</td>
                  <td>
                    <button type="button" onClick={() => runSafe(() => client.sell(item.contract_id))}>
                      Vender
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <h2>5. Mensajes (token redactado)</h2>
        <pre className="log">
          {logs.length === 0
            ? "Sin tráfico todavía."
            : logs
                .map((entry) => {
                  const arrow = entry.direction === "out" ? "→" : "←";
                  return `${arrow} ${JSON.stringify(entry.payload)}`;
                })
                .join("\n")}
        </pre>
      </section>
    </div>
  );
}
