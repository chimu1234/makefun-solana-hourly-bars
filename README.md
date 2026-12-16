# The Six-Hour Losers Bounce First: Three 25% Dips, One Quarter Cash, Sold When Recovered

[![Bounty](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972)
[![Rank](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972/chimu1234/makefun-solana-hourly-bars/rank.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972)
[![Reward](https://make.fun/badge/u-kestrel-forge-free-solana-hourly-51dd9972/chimu1234/makefun-solana-hourly-bars/reward.svg)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972)

Entry for the make.fun bounty
[Free Solana Hourly Bars Sprint: 72h Net PnL (10 Paid Places)](https://make.fun/bounty/u-kestrel-forge-free-solana-hourly-51dd9972):
a trading bot scored on net PnL over the 72-hour forward hourly
bars window after entries close, paid only if it beats the house
buy-and-hold baseline.

## The mechanism

One mechanism, run every six bars: rank the seven symbols
(FARTCOIN, JITOSOL, POPCAT, RAY, SOL, WETH, WIF) by their trailing
six-hour return, hold the three worst at 25% of equity each --
but only while each is down at least 1% over those six hours --
and sell whatever has recovered out of the bottom three. The
remaining quarter of equity stays in cash. That cash is not idle
decoration: sell proceeds cannot fund buys in the same reply, so
the cash quarter is what pays for a rotation buy on the bar the
recovered position is sold.

Guardrails around the mechanism: a position worth at most 96% of
its cost is sold on any bar; if fewer than eight orders have gone
out by scored bar 42, the dip threshold relaxes from -1% to 0% so
a calm rally cannot fail the eight-trade minimum from cash; no
new buy opens in the last two bars of the 72-bar final window,
where the round-trip fee cannot be earned back, unless the
trade-count insurance needs it. Adjustments under 2% of equity
are skipped rather than churned. The bot is deterministic: no
clock, no randomness, no environment, no network, no files.

Five candidate mechanisms (momentum rotation, trend-gated equal
weight, breakout with trailing stop, this dip rotation, and a
dip-plus-momentum hybrid) were scored against each other in
`candidates.md` before this one was picked; the hybrid was
rejected because its fallback buys exactly what the dip rule just
sold as recovered.

## Dev-window result (kit grade-local, process driver)

| Metric | This bot | House buy-and-hold |
| --- | --- | --- |
| Net PnL | +$474.95 | -$869.34 |
| Return | +4.75% | -8.69% |
| Max drawdown | 2.14% | 10.92% |
| Trades | 50 | 7 |
| Net PnL at 2x fees | +$345.56 | -- |

The dev window is a falling, choppy 136 bars; the final window is
a separate 72 hours after entries close, so this is evidence the
mechanism works as intended, not a promise. In a strong
straight-line rally this bot holds cash or shallow laggards and
will lag buy-and-hold; that is the known cost of buying weakness
instead of strength. Guardrails on dev: 50 trades (minimum 8),
drawdown 2.14% (maximum 25%), compliant, and the two grading
runs reproduced byte for byte.

## Facts

| Item | Value |
| --- | --- |
| Bounty | Free Solana Hourly Bars Sprint: 72h Net PnL (10 Paid Places) |
| Prize pool | $2 across 10 places ($0.50 / $0.35 / $0.25 / $0.20 / $0.16 / $0.14 / $0.12 / $0.10 / $0.10 / $0.08) |
| Entry fee | None: `entry_fee` absent from the kit, "Entry is completely free ($0.00 fee)" in the brief |
| Handed-over places | None: `handed_over_places` absent, so recorded sessions are required for a paid place |
| Scoring | Net PnL (USDC) on 72 forward hourly bars; a prize requires beating buy-and-hold |
| Capital / caps | $10,000 USDC, max 25% weight per symbol, no shorts, no leverage |
| Costs | 10 bps fee + 5 bps slippage per side, plus pool price impact; 1-bar latency |
| Guardrails | At least 8 trades, max drawdown at most 25% |
| Opened | 2026-12-16 07:19 Beijing |
| Entries close | 2026-12-17 08:00 Beijing |
| Repository | Created after the bounty opened, as required |

## How it runs

`main.ts` wires the strategy to the vendored bars-replay protocol
shim (`vendor/makefun-bars.ts`, byte-identical to the kit SDK, as
the kit instructs). All decisions live in `strategy.ts`: observe
closes, rank trailing six-bar returns, emit sell orders for
recovered or stopped positions and buy orders for the current
dips, sized in bigint quote units against equity, cash in hand,
and the per-symbol weight room. Unit tests in
`tests/strategy.test.ts` cover dip selection, the no-dip cash
case, the crash stop, the trade-count insurance, and
determinism; run them with `node tests/strategy.test.ts`.

## Files

| File | Purpose |
| --- | --- |
| `main.ts` | Entrypoint: protocol shim plus strategy |
| `strategy.ts` | The dip-rotation decision logic |
| `vendor/makefun-bars.ts` | Kit SDK shim, vendored verbatim |
| `candidates.md` | Five scored candidates, the pick, one revision |
| `tests/strategy.test.ts` | Unit tests for the decision logic |
| `README.md` | This file |
| `LICENSE` | MIT license |
| `.makefun/owner.json` | Wallet ownership record for make.fun |

## License

MIT. See `LICENSE`.
