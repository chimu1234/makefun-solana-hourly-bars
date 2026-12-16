// Entry point: wire the dip-rotation strategy to the bars-replay
// protocol shim. All decisions live in strategy.ts; the vendored
// shim in vendor/makefun-bars.ts owns the wire format.

import { runBars } from './vendor/makefun-bars.ts';
import { DipRotation } from './strategy.ts';

const strategy = new DipRotation();

await runBars({
  onBatch(state) {
    strategy.observe(state);
    return strategy.decide(state);
  },
});
