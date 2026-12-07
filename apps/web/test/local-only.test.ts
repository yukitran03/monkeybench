import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "../src/lib/local-only";

describe("assertLocalDatabase", () => {
  it("accepts localhost and 127.0.0.1", () => {
    expect(() => assertLocalDatabase("postgres://u:p@localhost:55432/db")).not.toThrow();
    expect(() => assertLocalDatabase("postgres://u:p@127.0.0.1:5432/db")).not.toThrow();
  });

  it("refuses any other host, so sample data can never reach a real database", () => {
    expect(() =>
      assertLocalDatabase("postgres://u:p@monkeybench.railway.internal:5432/db"),
    ).toThrow(/local/);
    expect(() => assertLocalDatabase("postgres://u:p@10.0.0.5:5432/db")).toThrow(/local/);
    expect(() => assertLocalDatabase(undefined)).toThrow();
  });
});
