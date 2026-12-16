// Unit tests for the dip-rotation decision logic, run with:
//   node tests/strategy.test.ts

import assert from 'node:assert/strict';
import test from 'node:test';
import { BarsState, type Batch, type Hello } from '../vendor/makefun-bars.ts';
import { DipRotation } from '../strategy.ts';

const SYMBOLS = ['AAA', 'BBB', 'CCC', 'DDD'];

function hello(): Hello {
  return {
    type: 'hello',
    protocol: 'agent-fun/bars-replay/v1',
    seed: '1',
    symbols: SYMBOLS.map((symbol) => ({
      symbol,
      mint: 'So11111111111111111111111111111111111111112',
      price_scale: 6,
      qty_scale: 6,
    })),
    capital: { quote: 'USDC', quote_scale: 6, quote_units: '10000000000' },
    bar_interval: '1h',
    first_close_ms: 3_600_000,
    caps: {
      max_open_positions: 10,
      max_orders_per_bar: 16,
      max_weight_bps: 2500,
      shorts: false,
      leverage: false,
    },
    fees: { fee_bps: 10, slippage_bps: 5, min_notional_quote_units: '1000000' },
    latency_bars: 1,
  };
}

function batch(
  seq: number,
  closes: Record<string, number>,
  account: Batch['account'] = {
    cash_quote_units: '10000000000',
    positions: [],
    equity_quote_units: '10000000000',
  },
): Batch {
  return {
    type: 'batch',
    seq,
    t: (seq + 1) * 3_600_000,
    bars: SYMBOLS.map((symbol) => {
      const scaled = String(Math.round(closes[symbol] * 1_000_000));
      return {
        symbol,
        t: (seq + 1) * 3_600_000,
        o: scaled,
        h: scaled,
        l: scaled,
        c: scaled,
        v: null,
        o_depth: ['2000000000000'],
        c_depth: ['2000000000000'],
      };
    }),
    fills: [],
    account,
  };
}

function feed(strategy: DipRotation, state: BarsState, closes: Record<string, number>[]) {
  let orders: ReturnType<DipRotation['decide']> = [];
  closes.forEach((close, seq) => {
    state.applyBatch(batch(seq, close));
    strategy.observe(state);
    orders = strategy.decide(state);
  });
  return orders;
}

test('buys the three worst six-hour losers at a quarter each, only if down 1%', () => {
  const state = new BarsState(hello());
  const strategy = new DipRotation();
  const flat = { AAA: 100, BBB: 100, CCC: 100, DDD: 100 };
  const closes = Array.from({ length: 6 }, () => ({ ...flat }));
  // Bar 6: AAA -5%, BBB -3%, CCC -2%, DDD -0.5% over six bars.
  closes.push({ AAA: 95, BBB: 97, CCC: 98, DDD: 99.5 });
  const orders = feed(strategy, state, closes);
  assert.equal(orders.length, 3);
  assert.deepEqual(
    orders.map((order) => order.symbol),
    ['AAA', 'BBB', 'CCC'],
  );
  for (const order of orders) {
    assert.equal(order.side, 'buy');
    if (order.side === 'buy') {
      assert.equal(BigInt(order.notional_quote_units as bigint), 2_500_000_000n);
    }
  }
});

test('no dip, no trade: a calm rally stays in cash before the insurance bar', () => {
  const state = new BarsState(hello());
  const strategy = new DipRotation();
  const closes = Array.from({ length: 7 }, (_, i) => ({
    AAA: 100 + i,
    BBB: 100 + i,
    CCC: 100 + i,
    DDD: 100 + i,
  }));
  assert.deepEqual(feed(strategy, state, closes), []);
});

test('crash stop sells a position at 96% of cost on any bar', () => {
  const state = new BarsState(hello());
  const strategy = new DipRotation();
  const closes = Array.from({ length: 3 }, () => ({ AAA: 95, BBB: 100, CCC: 100, DDD: 100 }));
  let orders: ReturnType<DipRotation['decide']> = [];
  closes.forEach((close, seq) => {
    state.applyBatch(
      batch(seq, close, {
        cash_quote_units: '7500000000',
        // 25 units of AAA bought at 100: cost $2,500, now worth $2,375.
        positions: [{ symbol: 'AAA', qty: '25000000', cost_quote_units: '2500000000' }],
        equity_quote_units: '9875000000',
      }),
    );
    strategy.observe(state);
    orders = strategy.decide(state);
  });
  assert.equal(orders.length, 1);
  assert.equal(orders[0].side, 'sell');
  assert.equal(orders[0].symbol, 'AAA');
});

test('insurance relaxes the threshold after bar 42 when orders are short', () => {
  const state = new BarsState(hello());
  const strategy = new DipRotation();
  // Everything falls too slowly for a -1% six-bar dip to qualify;
  // at bar 42 the insurance threshold of 0% lets the bottom three in.
  const falling = Array.from({ length: 43 }, (_, i) => ({
    AAA: 100 - i * 0.05,
    BBB: 100 - i * 0.04,
    CCC: 100 - i * 0.03,
    DDD: 100 - i * 0.02,
  }));
  const orders = feed(strategy, state, falling);
  assert.ok(orders.length > 0, 'insurance buys the shallow losers');
  assert.ok(orders.every((order) => order.side === 'buy'));
});

test('deterministic: the same bars produce the same orders twice', () => {
  const run = () => {
    const state = new BarsState(hello());
    const strategy = new DipRotation();
    const closes = Array.from({ length: 25 }, (_, i) => ({
      AAA: 100 - i * 0.4 + (i % 5),
      BBB: 100 + (i % 7) - i * 0.2,
      CCC: 100 - (i % 3),
      DDD: 100 + i * 0.1 - (i % 4),
    }));
    const all: string[] = [];
    closes.forEach((close, seq) => {
      state.applyBatch(batch(seq, close));
      strategy.observe(state);
      all.push(JSON.stringify(strategy.decide(state), (_, v) =>
        typeof v === 'bigint' ? v.toString() : v,
      ));
    });
    return all.join('\n');
  };
  assert.equal(run(), run());
});
