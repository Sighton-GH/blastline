// A frozen visual fixture must use the same stationary clock before and after
// native Resume writes performance.now(). Zero is the production loop's
// no-elapsed sentinel, so the next callback cannot advance decorative ambience.
// This is only for frozen visual fault fixtures, never performance measurement.
export function installFrozenVisualClock() {
  const nativeRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = callback => nativeRaf(() => callback(0));
}
