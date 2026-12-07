/**
 * Sends a transaction that creates one program account, at most once.
 * - If the account is already there with the wanted contents, returns the signature that created
 *   it and sends nothing (a retry after a lost confirmation, or a rerun).
 * - If a different account holds the address, refuses without sending.
 * - If the send throws but the account landed anyway (the confirmation was lost, say a websocket
 *   drop or a 429), returns the creating signature instead of failing.
 */
export async function sendOnce<T>(op: {
  /** The decoded account at the address if the program owns it, else null. */
  existing: () => Promise<T | null>;
  same: (found: T) => boolean;
  creationSignature: () => Promise<string>;
  send: () => Promise<string>;
  what: string;
}): Promise<string> {
  const before = await op.existing();
  if (before !== null) {
    if (op.same(before)) return op.creationSignature();
    throw new Error(`${op.what} already exists with different contents`);
  }
  try {
    return await op.send();
  } catch (error) {
    const after = await op.existing().catch(() => null);
    if (after !== null && op.same(after)) return op.creationSignature();
    throw error;
  }
}
