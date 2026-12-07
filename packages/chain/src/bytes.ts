/** 32 bytes from 64 hex characters. */
export function hash32(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("expected a 32-byte hex hash");
  return Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
}

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function i64(n: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, BigInt(n), true);
  return out;
}

export function u32(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
}

export function concat(...parts: ArrayLike<number>[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function u16(n: number): Uint8Array {
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, n, true);
  return out;
}

/** A borsh vector of f64. */
export function f64Vec(xs: readonly number[]): Uint8Array {
  const out = new Uint8Array(4 + 8 * xs.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, xs.length, true);
  xs.forEach((x, i) => view.setFloat64(4 + 8 * i, x, true));
  return out;
}

/** A borsh vector of u16. */
export function u16Vec(xs: readonly number[]): Uint8Array {
  const out = new Uint8Array(4 + 2 * xs.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, xs.length, true);
  xs.forEach((x, i) => view.setUint16(4 + 2 * i, x, true));
  return out;
}
