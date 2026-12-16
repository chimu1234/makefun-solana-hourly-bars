// The one mechanism: buy the six-hour losers, sell them recovered.
//
// Every six scored bars the seven symbols are ranked by their
// trailing six-bar return. The three worst are held at 25% of
// equity each, but only while they are actually down at least 1%
// over those six bars; anything that has recovered out of the
// bottom three is sold, and the uninvested quarter stays in cash.
// That cash quarter is also what funds a rotation buy on the same
// bar as the sells it replaces, because sell proceeds never fund
// buys in the same reply.
//
// Guardrails, not extra mechanisms: a position worth at most 96%
// of its cost is sold on any bar (crash stop); if fewer than eight
// orders have gone out by scored bar 42, the dip threshold relaxes
// from -1% to 0% so a calm rally cannot leave the bot under the
// eight-trade minimum in cash; and no new buy opens in the last
// two bars of the known 72-bar final window, where the round-trip
// fee cannot be earned back, unless the trade-count insurance
// needs it. Deterministic: no clock, no randomness, no environment.

import type { BarsState, OrderInput } from './vendor/makefun-bars.ts';

export const LOOKBACK_BARS = 6;
export const REBALANCE_EVERY_BARS = 6;
export const MAX_HOLDINGS = 3;
export const TARGET_WEIGHT_BPS = 2_500n;
export const DIP_THRESHOLD = -0.01;
export const INSURANCE_FROM_BAR = 42;
export const MIN_ORDERS = 8;
export const FINAL_WINDOW_BARS = 72;
export const MAX_SLIPPAGE_BPS = 1_000;

const BPS = 10_000n;
// Ignore adjustments smaller than 2% of equity: churn pays 15 bps a
// side and buys nothing.
const MIN_ADJUST_BPS = 200n;

interface ClosePoint {
  t: number;
  close: number;
}

export class DipRotation {
  readonly #closes = new Map<string, ClosePoint[]>();
  #ordersSent = 0;

  get ordersSent(): number {
    return this.#ordersSent;
  }

  /** Record each symbol's latest close once per bar. Call before decide. */
  observe(state: BarsState): void {
    for (const info of state.hello.symbols) {
      const bar = state.latest.get(info.symbol);
      if (bar === undefined) continue;
      let series = this.#closes.get(info.symbol);
      if (series === undefined) {
        series = [];
        this.#closes.set(info.symbol, series);
      }
      if (series.length > 0 && series[series.length - 1].t === bar.t) continue;
      series.push({ t: bar.t, close: Number(bar.c) / 10 ** info.price_scale });
    }
  }

  /** Trailing return over the lookback, or null without enough bars. */
  trailingReturn(symbol: string): number | null {
    const series = this.#closes.get(symbol);
    if (series === undefined || series.length <= LOOKBACK_BARS) return null;
    const now = series[series.length - 1].close;
    const then = series[series.length - 1 - LOOKBACK_BARS].close;
    if (!(then > 0)) return null;
    return now / then - 1;
  }

  /**
   * The symbols to hold after this bar's rebalance, worst trailing
   * return first, or null when this bar is not a rebalance bar.
   */
  targets(state: BarsState, scoredSeq: number): string[] | null {
    if (scoredSeq < LOOKBACK_BARS) return null;
    if ((scoredSeq - LOOKBACK_BARS) % REBALANCE_EVERY_BARS !== 0) return null;
    const threshold =
      scoredSeq >= INSURANCE_FROM_BAR && this.#ordersSent < MIN_ORDERS ? 0 : DIP_THRESHOLD;
    const ranked: { symbol: string; ret: number }[] = [];
    for (const info of state.hello.symbols) {
      const ret = this.trailingReturn(info.symbol);
      if (ret !== null) ranked.push({ symbol: info.symbol, ret });
    }
    ranked.sort((a, b) => a.ret - b.ret || (a.symbol < b.symbol ? -1 : 1));
    return ranked
      .slice(0, MAX_HOLDINGS)
      .filter((entry) => entry.ret < threshold)
      .map((entry) => entry.symbol);
  }

  /** Orders for this batch: crash stops every bar, rotation on schedule. */
  decide(state: BarsState): OrderInput[] {
    if (state.warmingUp) return [];
    const scoredSeq = state.seq - state.warmupBars;
    const equity = state.equity;
    if (equity <= 0n) return [];
    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    const minAdjust = (equity * MIN_ADJUST_BPS) / BPS;
    const orders: OrderInput[] = [];

    // Crash stop: any position down to 96% of cost goes, this bar,
    // whatever the rotation schedule says.
    const stopped = new Set<string>();
    for (const [symbol, position] of state.positions) {
      if (position.qty <= 0n || position.cost <= 0n) continue;
      const value = state.value(symbol, position.qty);
      if (value * 100n <= position.cost * 96n) {
        stopped.add(symbol);
        orders.push({
          side: 'sell',
          symbol,
          qty: position.qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
      }
    }

    const targets = this.targets(state, scoredSeq);
    if (targets !== null) {
      const wanted = new Set(targets.filter((symbol) => !stopped.has(symbol)));
      const targetValue = (equity * TARGET_WEIGHT_BPS) / BPS;

      // Sell what recovered out of the bottom three; trim what ran
      // far past its quarter back toward it.
      for (const [symbol, position] of state.positions) {
        if (position.qty <= 0n || stopped.has(symbol)) continue;
        const value = state.value(symbol, position.qty);
        if (!wanted.has(symbol)) {
          orders.push({
            side: 'sell',
            symbol,
            qty: position.qty,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          });
        } else if (value - targetValue > minAdjust && value > 0n) {
          const excessQty = (position.qty * (value - targetValue)) / value;
          if (excessQty > 0n) {
            orders.push({
              side: 'sell',
              symbol,
              qty: excessQty,
              max_slippage_bps: MAX_SLIPPAGE_BPS,
            });
          }
        }
      }

      // Buy the dips up to a quarter each, worst first, funded only
      // by cash already in hand. In the last two bars of the final
      // window a new buy cannot earn its fees back, so it waits --
      // unless the trade-count insurance is what is buying.
      const lateWindow =
        scoredSeq >= FINAL_WINDOW_BARS - 2 && scoredSeq < FINAL_WINDOW_BARS;
      const insuranceBuying =
        scoredSeq >= INSURANCE_FROM_BAR && this.#ordersSent < MIN_ORDERS;
      if (!lateWindow || insuranceBuying) {
        let cashLeft = state.cash;
        for (const symbol of targets) {
          if (stopped.has(symbol)) continue;
          const held = state.positions.get(symbol);
          const heldValue = held === undefined ? 0n : state.value(symbol, held.qty);
          let amount = targetValue - heldValue;
          if (amount <= minAdjust) continue;
          const room = state.weightRoom(symbol);
          if (amount > room) amount = room;
          if (amount > cashLeft) amount = cashLeft;
          if (amount < minNotional) continue;
          orders.push({
            side: 'buy',
            symbol,
            notional_quote_units: amount,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          });
          cashLeft -= amount;
        }
      }
    }

    const capped = orders.slice(0, state.hello.caps.max_orders_per_bar);
    this.#ordersSent += capped.length;
    return capped;
  }
}
