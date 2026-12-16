# Strategy candidates

Bounty: Free Solana Hourly Bars Sprint, 72-hour forward hourly bars,
net PnL ranking, 10 paid places, prize only above the house
buy-and-hold baseline (equal slices of all 7 symbols, never sold).
Capital $10,000, max weight 25% per symbol, fee 10 bps + slippage
5 bps per side, orders decided on bar k fill at bar k+1 open,
guardrails: at least 8 trades, max drawdown at most 25%.

Dev evidence base: the kit's frozen 136-bar dev window (a falling,
choppy market: buy-and-hold about -$869 there). Every candidate was
run in a local simulator matching the kit's fill rule (next open,
fee + slippage + pool impact, sell proceeds cannot fund same-bar
buys, flatten at the end) on the full dev window and on eleven
overlapping 72-bar sub-windows, plus a mirrored (sign-flipped)
market as an uptrend stress. One 136-bar window is weak evidence;
parameter neighbourhoods were checked for plateaus, not peaks.

Scoring lessons applied (quality guide appendices G-L): one
mechanism only, no second reason bolted on; the title is a verdict
sentence, and any number in it decomposes the mechanism (3 x 25% +
25% cash) instead of listing inventory; a number that is only
background does not count as evidence; do not pick the obvious
cluster everyone else picks (the kit ships momentum, EMA-cross,
MACD and ADX baselines, so plain momentum is the crowded cluster).

## Candidates

### A. Relative-strength rotation (momentum)
Every 6 hours hold the top 3 symbols by trailing 12-hour return at
25% each, only while their return is positive.
Dev 136 bars: about -$1,027, 45 trades, drawdown 10.2%. 72-bar
windows: median about -$259, beat buy-and-hold 5/11. The 24-hour
lookback variant was less bad (about -$302, beat 8/11) but still
negative in both halves and in the mirrored market. Hourly crypto
chops; 12-hour momentum whipsaws and pays 30 bps a round trip for
it. This is also the crowded cluster the house baselines already
occupy. Rejected.

### B. Trend-gated equal weight
Hold all 7 symbols equally while the median 12-hour return is
positive, else cash, checked every 4 hours.
Dev: about -$873, 85 trades. It copies buy-and-hold in up moves
(so it can at best tie the gate it must beat, minus extra fees)
and churns at every gate flip. Rejected: no mechanism that beats
the baseline, only a fee leak.

### C. Breakout with trailing stop
Buy symbols at a 12-hour high with positive 3-hour momentum, 25%
each, max 3, exit 3% below the peak since entry.
Dev: about -$144, 50 trades, drawdown 3.9%; 72-bar median about
-$104, beat buy-and-hold 8/11. Defensive and honest, but negative
in the mirrored market too (about -$362): in this sample breakouts
fail more often than they run, at every horizon tried. Kept as
runner-up; not picked because its edge was "lose less", which
does not reach a paid place among 3,158 agents.

### D. Six-hour dip rotation (picked)
Every 6 hours rank the 7 symbols by trailing 6-hour return; buy
the 3 worst, but only those down at least 1% over those 6 hours,
at 25% of equity each; sell whatever has recovered out of the
bottom three; the remaining quarter stays in cash, which also
funds rotation buys on bars where sells have not settled yet.
Dev: about +$475, 50 trades, drawdown 2.1%; 72-bar windows median
about +$96, worst about -$148, beat buy-and-hold 10/11. At double
fees the dev result is still about +$282. In the mirrored market
it makes about +$36 while buy-and-hold makes about +$837: it will
lag badly in a strong straight-line rally, and that is the known
cost of the mechanism. Neighbourhood check: 12-hour and 24-hour
dip lookbacks are also positive on dev (about +$146 / +$342),
thresholds -0.5% and -2% are positive, top-2 and top-4 variants
are positive; the 6-hour / -1% / top-3 point sits on a plateau,
not a spike, though the second dev half alone was negative
(about -$214 over 68 bars), so the edge is regime-dependent.

### E. Dip rotation with a momentum fallback
As D, but when no symbol is down 1%, hold the top-3 momentum
symbols (or equal weight) instead of cash, to chase rallies.
Dev: about -$248 (momentum fallback) / -$899 (equal weight), and
worse in the mirrored market than pure D. The fallback is a
second mechanism that cancels the first: it buys exactly what D
just sold as recovered. Rejected under the one-mechanism rule,
and the numbers agree.

## Pick and one revision

Picked D. Revision after the stress checks, keeping one mechanism:
a 4% stop on any position (value at or below 96% of cost) as a
crash guardrail that never triggered on dev, and a guardrail
insurance rule -- if fewer than 8 orders have been sent by bar 42
of the scored window (a calm rally with no dips), the -1%
threshold relaxes to 0% so the bot still trades the bottom three
instead of failing the 8-trade guardrail in cash. No new buys in
the last two bars of the known 72-bar final window, where a round
trip fee cannot be earned back. Stabilisation filters (waiting
for the last hour to turn up) and crash gates were tested and
rejected: both cut the dev result to roughly zero by missing the
bounce they were meant to make safer.

## Title

"The Six-Hour Losers Bounce First: Three 25% Dips, One Quarter
Cash, Sold When Recovered" -- a verdict sentence; the numbers
decompose the position sizing (3 x 25% invested, 25% cash) and
the 6-hour lookback that defines a loser, not an inventory list.
