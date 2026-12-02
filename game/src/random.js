// Seeded random numbers, so a race with the same seed plays out exactly
// the same way every time. Mulberry32: a 32-bit state that advances by a
// fixed odd constant and is mixed with shifts and multiplies, giving a
// uniform value in [0, 1) on each call.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small helper for picking a value inside a range from a generator.
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}
