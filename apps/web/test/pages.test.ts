import { describe, expect, it } from "vitest";
import { askedPage, pageCount, pageLinks, pageParam, pageSlice } from "../src/lib/pages";

describe("pageCount", () => {
  it("is at least one page, and a page more for every 15 rows past the first 15", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(15)).toBe(1);
    expect(pageCount(16)).toBe(2);
    expect(pageCount(45)).toBe(3);
    expect(pageCount(7, 3)).toBe(3);
  });
});

describe("askedPage", () => {
  it("reads ?page= as a whole page number before the list is counted", () => {
    expect(askedPage(undefined)).toBe(1);
    expect(askedPage("3")).toBe(3);
    expect(askedPage("40")).toBe(40);
    expect(askedPage(["2", "3"])).toBe(2);
    for (const raw of ["0", "-2", "2.5", "abc", " 2", ""]) expect(askedPage(raw)).toBe(1);
  });
});

describe("pageParam", () => {
  it("reads ?page= as a page that exists", () => {
    expect(pageParam(undefined, 4)).toBe(1);
    expect(pageParam("3", 4)).toBe(3);
    expect(pageParam(["2", "3"], 4)).toBe(2);
  });

  it("sends a page past the end to the last page", () => {
    expect(pageParam("99", 4)).toBe(4);
  });

  it("treats anything that is not a whole page number as the first page", () => {
    for (const raw of ["0", "-2", "2.5", "abc", " 2", "", "1e3"]) expect(pageParam(raw, 4)).toBe(1);
  });
});

describe("pageLinks", () => {
  it("lists every page when there are few", () => {
    expect(pageLinks(1, 1)).toEqual([1]);
    expect(pageLinks(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps the first, the last and the pages either side of the current one", () => {
    expect(pageLinks(1, 12)).toEqual([1, 2, "gap", 12]);
    expect(pageLinks(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
    expect(pageLinks(12, 12)).toEqual([1, "gap", 11, 12]);
  });

  it("shows a page rather than a gap that would hide only that page", () => {
    expect(pageLinks(4, 12)).toEqual([1, 2, 3, 4, 5, "gap", 12]);
    expect(pageLinks(9, 12)).toEqual([1, "gap", 8, 9, 10, 11, 12]);
  });
});

describe("pageSlice", () => {
  it("cuts the rows of one page", () => {
    const rows = Array.from({ length: 7 }, (_, i) => i);
    expect(pageSlice(rows, 1, 3)).toEqual([0, 1, 2]);
    expect(pageSlice(rows, 3, 3)).toEqual([6]);
  });
});
