import { describe, expect, it } from "vitest";
import { sendOnce } from "../src/send-once";

type Acct = { commitment: string };

function world(start: Acct | null, opts: { landsThenFails?: boolean; fails?: boolean } = {}) {
  let account = start;
  let sends = 0;
  return {
    get sends() {
      return sends;
    },
    existing: async () => account,
    creationSignature: async () => "sig-created",
    send: async () => {
      sends++;
      if (opts.landsThenFails) {
        account = { commitment: "c" };
        throw new Error("websocket closed before confirmation");
      }
      if (opts.fails) throw new Error("blockhash expired");
      account = { commitment: "c" };
      return "sig-new";
    },
  };
}

const want = (a: Acct) => a.commitment === "c";

describe("sendOnce", () => {
  it("sends when nothing is there yet", async () => {
    const w = world(null);
    expect(await sendOnce({ ...w, same: want, what: "seal" })).toBe("sig-new");
    expect(w.sends).toBe(1);
  });

  it("returns the creating signature without sending when the same account is already there", async () => {
    const w = world({ commitment: "c" });
    expect(await sendOnce({ ...w, same: want, what: "seal" })).toBe("sig-created");
    expect(w.sends).toBe(0);
  });

  it("refuses without sending when a different account holds the address", async () => {
    const w = world({ commitment: "other" });
    await expect(sendOnce({ ...w, same: want, what: "seal" })).rejects.toThrow(
      /seal already exists with different contents/,
    );
    expect(w.sends).toBe(0);
  });

  it("returns the signature when the send fails but the transaction landed", async () => {
    const w = world(null, { landsThenFails: true });
    expect(await sendOnce({ ...w, same: want, what: "seal" })).toBe("sig-created");
  });

  it("rethrows when the send fails and nothing landed", async () => {
    const w = world(null, { fails: true });
    await expect(sendOnce({ ...w, same: want, what: "seal" })).rejects.toThrow("blockhash expired");
  });
});
