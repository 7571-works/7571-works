"use client";
import { TokenIcon } from "./token-icon";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useMarkets, usePortfolio } from "@/hooks/data";
import { fromRaw, short, num } from "@/lib/analytics";
import { Panel, Title, State, OnchainReference } from "./ui";
import { WalletButton } from "./shell";
export function PortfolioPage({
  activity = false,
  position,
}: {
  activity?: boolean;
  position?: string;
}) {
  const { publicKey } = useWallet();
  const q = usePortfolio();
  const markets = useMarkets();
  function exportCsv() {
    if (!q.data) return;
    const rows = [
      ["mint", "raw_amount", "decimals", "token_account"],
      ...q.data.tokens.map((t) => [
        t.mint,
        t.amount,
        String(t.decimals),
        t.account,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "modular-balances.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  const tokens =
    q.data?.tokens.filter((t) => !position || t.mint === position) || [];
  return (
    <>
      <Title
        title={
          activity
            ? "Wallet activity"
            : position
              ? "Position detail"
              : "Your portfolio"
        }
        description={
          publicKey
            ? `Mainnet wallet ${short(publicKey.toBase58())} · non-custodial`
            : "Your wallet is the authority. Connect to inspect balances, allocations and activity."
        }
      >
        {publicKey && (
          <button onClick={() => q.refetch()} disabled={q.isFetching}>
            Refresh balances
          </button>
        )}
      </Title>
      <Link href="/treasury" className="button">Plan your treasury ↗</Link>
      <Link href="/stress" className="button">Stress test a position ↗</Link>
      <Link href="/income-ladder" className="button">
        Build an Allocation Matrix ↗
      </Link>
      <Link href="/rollover" className="zap-banner rollover-banner">
        <span>
          <b>Keep your principal working</b>
          <small>
            Open the Maturity Relay to move Principal into your next maturity.
          </small>
        </span>
        <span className="zap-banner-cta">Rollover ↗</span>
      </Link>
      {!publicKey ? (
        <Panel>
          <div className="connect-state">
            <span className="connect-symbol">↗</span>
            <h2>Your account. Every position in view.</h2>
            <p>
              Connect Phantom, Solflare, Backpack, or another Wallet Standard
              wallet to view balances and transactions.
            </p>
            <WalletButton />
            <small>Connecting does not authorize transactions.</small>
          </div>
        </Panel>
      ) : q.isPending ? (
        <State title="Reading your wallet…" />
      ) : q.isError ? (
        <State
          title="Wallet data unavailable"
          detail={q.error.message}
          retry={() => q.refetch()}
        />
      ) : (
        q.data && (
          <>
            {q.data.errors.length > 0 && (
              <div className="notice">
                Partial data: {q.data.errors.join(" · ")}. Missing values are
                not zero.
              </div>
            )}
            {!activity && (
              <>
                <div className="market-intro">
                  <div>
                    <span>Available SOL</span>
                    <strong>
                      {q.data.sol == null
                        ? "—"
                        : fromRaw(String(q.data.sol), 9)}
                    </strong>
                  </div>
                  <div>
                    <span>Token accounts</span>
                    <strong>{q.data.tokens.length}</strong>
                  </div>
                  <div>
                    <span>Priced wallet balances</span>
                    <strong className="small-value">
                      {q.data.valuation?.knownUsd == null
                        ? "—"
                        : "$" + num(q.data.valuation.knownUsd, 2)}
                    </strong>
                  </div>
                  <div>
                    <span>Indexed Yield Rights positions</span>
                    <strong className="small-value">
                      {q.data.ytAccounting?.length ?? "—"}
                    </strong>
                  </div>
                </div>
                <p className="footnote">
                  USD estimates use recent high-confidence DefiLlama prices.{" "}
                  {q.data.valuation?.unpricedAccounts ?? tokens.length} token
                  accounts lack a supported price. Deposited positions and
                  unpriced assets are excluded; this is not your total net worth
                  or liquidation value.
                  {q.data.valuation?.oldestPriceTimestamp && (
                    <>
                      {" "}
                      Oldest price observation:{" "}
                      {new Date(q.data.valuation.oldestPriceTimestamp * 1000)
                        .toISOString()
                        .replace("T", " ")
                        .replace(".000Z", " UTC")}
                      .
                    </>
                  )}
                </p>
                {q.data.ytAccounting && q.data.ytAccounting.length > 0 && (
                  <Panel title="Indexed Yield Rights accounting">
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Market</th>
                            <th>Tracked Yield Rights</th>
                            <th>Average cost (indexer)</th>
                            <th>Realized P&amp;L (indexer units)</th>
                            <th>Claimed yield / rewards USD</th>
                          </tr>
                        </thead>
                        <tbody>
                          {q.data.ytAccounting.map((row) => {
                            const market = markets.data?.markets.find(
                              (m) => m.vaultAddress === row.vaultAddress,
                            );
                            return (
                              <tr key={row.vaultAddress}>
                                <td>
                                  <Link href={"/trade/" + row.vaultAddress}>
                                    {market?.tokenName ||
                                      short(row.vaultAddress)}
                                  </Link>
                                </td>
                                <td>
                                  {num(
                                    row.balanceLamports / 10 ** row.decimals,
                                    6,
                                  )}
                                </td>
                                <td>{num(row.avgCostBasis, 6)}</td>
                                <td>
                                  {num(
                                    row.totalRealizedPnlLamports /
                                      10 ** row.decimals,
                                    6,
                                  )}
                                </td>
                                <td>
                                  $
                                  {num(
                                    row.claimedInterestUsd +
                                      row.claimedEmissionsUsd,
                                    2,
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="footnote">
                      Source: Exponent position indexer. Realized P&amp;L is in
                      the source’s accounting units, not USD; values across
                      markets are not summed. Transfers and missing acquisition
                      history can produce incomplete cost basis. Claimed
                      interest and emissions are reported separately from
                      trading P&amp;L.
                    </p>
                  </Panel>
                )}
                <Panel
                  title="Account token inventory"
                  action={<button onClick={exportCsv}>Export CSV</button>}
                >
                  {tokens.length ? (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Asset</th>
                            <th>Balance</th>
                            <th>Estimated USD</th>
                            <th>Mint</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tokens.map((t) => {
                            const m = markets.data?.markets.find((m) =>
                              [
                                m.ptMint,
                                m.ytMint,
                                m.underlyingAsset.mint,
                              ].includes(t.mint),
                            );
                            const symbol = m
                              ? (t.mint === m.ptMint
                                  ? "Principal-"
                                  : t.mint === m.ytMint
                                    ? "Yield Rights-"
                                    : "") + m.tokenName
                              : short(t.mint);
                            return (
                              <tr key={t.account}>
                                <td>
                                  <Link href={"/portfolio/" + t.mint}>
                                    {m && (
                                      <TokenIcon
                                        name={m.tokenName}
                                        className="inline-token"
                                      />
                                    )}{" "}
                                    {symbol}
                                  </Link>
                                </td>
                                <td className="num">
                                  {fromRaw(t.amount, t.decimals)}
                                </td>
                                <td className="num">
                                  {t.usdValue == null
                                    ? "—"
                                    : "$" + num(t.usdValue, 2)}
                                </td>
                                <td>
                                  <OnchainReference value={t.mint}>
                                    {short(t.mint)}
                                  </OnchainReference>
                                </td>
                                <td>
                                  {m ? (
                                    <><Link href={"/trade/" + m.vaultAddress}>View market ↗</Link>{[m.ptMint, m.ytMint].includes(t.mint) && <Link className="button" href={"/stress?market=" + m.vaultAddress + "&kind=" + (t.mint === m.ptMint ? "PT" : "YT") + "&amount=" + fromRaw(t.amount, t.decimals)}>Stress test ↗</Link>}</>
                                  ) : (
                                    <Link href="/trade">Swap in 7571 Works</Link>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <State
                      title={
                        position
                          ? "No balance for this mint"
                          : "No nonzero SPL balances found"
                      }
                      detail="SOL is shown separately. Deposited balances are listed below."
                    />
                  )}
                </Panel>
                <div className="two-col">
                  <Panel title="Deposited Yield Rights exposure">
                    {q.data.yt === null ? (
                      <State title="Indexed Yield Rights positions unavailable" />
                    ) : q.data.yt.length ? (
                      q.data.yt.map((row, i) => (
                        <div className="position-row" key={i}>
                          <Link href={"/markets/" + String(row.vault_address)}>
                            {short(String(row.vault_address))}
                          </Link>
                          <dl className="details">
                            <div>
                              <dt>Core raw units</dt>
                              <dd>{String(row.core_balance ?? "—")}</dd>
                            </div>
                            <div>
                              <dt>Open orderbook raw units</dt>
                              <dd>{String(row.orderbook_open ?? "—")}</dd>
                            </div>
                          </dl>
                          <Link href={"/trade/" + String(row.vault_address)}>
                            Review yield & claims
                          </Link>
                        </div>
                      ))
                    ) : (
                      <State title="No indexed deposited Yield Rights positions" />
                    )}
                    <p className="footnote">
                      Exponent indexer; wallet Yield Rights tokens above are separate. Raw
                      units are not a value estimate.
                    </p>
                  </Panel>
                  <Panel title="CLMM liquidity positions">
                    {q.data.lp === null ? (
                      <State title="Indexed LP positions unavailable" />
                    ) : q.data.lp.length ? (
                      q.data.lp.map((row, i) => (
                        <div className="position-row" key={i}>
                          <OnchainReference
                            value={String(row.position_address)}
                          >
                            {short(String(row.position_address))}
                          </OnchainReference>
                          <dl className="details">
                            <div>
                              <dt>LP raw units</dt>
                              <dd>{String(row.lp_balance ?? "—")}</dd>
                            </div>
                            <div>
                              <dt>Ticks</dt>
                              <dd>
                                {String(row.lower_tick)} –{" "}
                                {String(row.upper_tick)}
                              </dd>
                            </div>
                            <div>
                              <dt>Principal fees owed (raw)</dt>
                              <dd>{String(row.tokens_owed_pt ?? "—")}</dd>
                            </div>
                            <div>
                              <dt>SY fees owed (raw)</dt>
                              <dd>{String(row.tokens_owed_sy ?? "—")}</dd>
                            </div>
                          </dl>
                          <Link
                            href={
                              typeof row.vault_address === "string"
                                ? "/trade/" + row.vault_address
                                : "/trade"
                            }
                          >
                            Withdraw / manage
                          </Link>
                        </div>
                      ))
                    ) : (
                      <State title="No indexed LP positions" />
                    )}
                  </Panel>
                </div>
                <Panel title="Settlement calendar">
                  {markets.data?.markets
                    .filter((m) =>
                      q.data!.tokens.some(
                        (t) => t.mint === m.ptMint || t.mint === m.ytMint,
                      ),
                    )
                    .map((m) => (
                      <div className="balance-row" key={m.vaultAddress}>
                        <Link href={"/markets/" + m.vaultAddress}>
                          <TokenIcon
                            name={m.tokenName}
                            className="inline-token"
                          />{" "}
                          {m.tokenName}
                        </Link>
                        <span>
                          {new Date(m.maturityDateUnixTs * 1000)
                            .toISOString()
                            .slice(0, 10)}{" "}
                          UTC
                        </span>
                      </div>
                    ))}
                  <p className="footnote">
                    Schedule covers recognized wallet Principal/Yield Rights tokens only.
                    Strategy vaults, orderbook escrows and other positions may
                    be omitted; consult the provider for complete exposure.
                  </p>
                </Panel>
              </>
            )}
            <Panel title="Recent operations">
              {q.data.history === null ? (
                <State title="Activity unavailable" />
              ) : q.data.history.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Signature</th>
                        <th>Time</th>
                        <th>Onchain state</th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.data.history.map((t) => (
                        <tr key={t.signature}>
                          <td>
                            <OnchainReference value={t.signature}>
                              {short(t.signature)}
                            </OnchainReference>
                          </td>
                          <td>
                            {t.blockTime
                              ? new Date(t.blockTime * 1000).toLocaleString()
                              : "Pending"}
                          </td>
                          <td>
                            {t.err
                              ? "Failed"
                              : t.confirmationStatus || "Pending"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <State title="No recent transactions returned" />
              )}
            </Panel>
            <p className="footnote">
              Retrieved {new Date(q.data.fetchedAt).toLocaleString()}. RPC
              history is limited to the latest 25 wallet signatures.
            </p>
          </>
        )
      )}
    </>
  );
}

