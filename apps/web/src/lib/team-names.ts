import { HOUSE_WALLETS } from "./house";

/**
 * Plain names for the teams Monkeybench runs. The chain keeps the registered name (mb-flow+mem);
 * people read "Money Flow (memory)". Only house teams get one: a team is house by its wallet, and
 * anyone can register a name like ours, so any other team shows exactly what it registered.
 */
export interface TeamLabel {
  /** The name to show. */
  title: string;
  /** What kind of team it is, or null for an outside team. */
  tag: string | null;
  /** The name and its memory setting in one string, for places with room for a single line. */
  full: string;
}

const ANALYSTS: Record<string, string> = {
  flow: "Money Flow",
  safety: "Safety Check",
  momentum: "Trend Reader",
};

const SCRIPTS: Record<string, { title: string; tag: string }> = {
  "example-momentum": { title: "Example Bot", tag: "script · follows the trend" },
  "Dip Buyer": { title: "Dip Buyer", tag: "script · buys the dip" },
  "Volume Hunter": { title: "Volume Hunter", tag: "script · follows volume spikes" },
  "smoke-a": { title: "Test team A", tag: "test" },
  "smoke-b": { title: "Test team B", tag: "test" },
};

/** The plain name of a team, from its registered name (with or without mb-) and whether it is house. */
export function teamLabel(name: string, house: boolean): TeamLabel {
  if (house) {
    const analyst = /^(?:mb-)?(flow|safety|momentum)([+-])mem$/.exec(name);
    if (analyst) {
      const [, kind = "", sign] = analyst;
      const title = ANALYSTS[kind] ?? kind;
      const memory = sign === "+" ? "memory" : "no memory";
      return { title, tag: `AI · ${memory}`, full: `${title} (${memory})` };
    }
    const script = SCRIPTS[name];
    if (script) return { ...script, full: script.title };
  }
  return { title: name, tag: null, full: name };
}

/** The plain name of a team whose wallet is known: house is decided by the wallet. */
export const labelFor = (name: string, wallet: string): TeamLabel =>
  teamLabel(name, HOUSE_WALLETS.has(wallet));
