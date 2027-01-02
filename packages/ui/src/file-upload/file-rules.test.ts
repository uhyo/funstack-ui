import { describe, expect, it } from "vitest";
import { defaultAnnouncement, isAccepted, judgeFiles } from "./file-rules.js";
import type { FileLimits, Given } from "./file-rules.js";

const file = (name: string, type = "", size = 1) => new File(["x".repeat(size)], name, { type });
const given = (...files: File[]): Given[] => files.map((f) => ({ file: f, path: "" }));
const limits = (patch: Partial<FileLimits> = {}): FileLimits => ({
  accept: undefined,
  maxSize: undefined,
  maxFiles: undefined,
  multiple: true,
  ...patch,
});
const judge = (files: Given[], patch: Partial<FileLimits> = {}, count = 0) => {
  const { added, refused } = judgeFiles(files, limits(patch), count);
  return {
    added: added.map((one) => one.file.name),
    refused: refused.map(({ name, reason }) => `${name}: ${reason}`),
  };
};

describe("isAccepted (file-upload.md 5)", () => {
  it.each([
    ["a.PDF", "", ".pdf", true],
    ["a.pdf", "application/pdf", "application/pdf", true],
    ["a.png", "image/png", "image/*,.pdf", true],
    ["a.heic", "", "image/*", false],
    ["a.heic", "", "image/*, .HEIC", true],
    ["a.csv", "text/csv;charset=utf-8", "text/csv", true],
    ["a.txt", "text/plain", "image/*", false],
    ["imageless", "", "image/*", false],
    // Not a token, as in the browsers.
    ["a.txt", "text/plain", "pdf", true],
    ["a.txt", "text/plain", "", true],
    ["a.bin", "", "*/*", true],
  ])("%s (%s) against %s", (name, type, accept, expected) => {
    expect(isAccepted(file(name, type), accept)).toBe(expected);
  });
});

describe("judgeFiles (file-upload.md 5)", () => {
  it("adds the files that pass and refuses the others", () => {
    const files = given(file("a.png", "image/png"), file("b.txt"), file("c.png", "image/png", 9));
    expect(judge(files, { accept: "image/*", maxSize: 5 })).toEqual({
      added: ["a.png"],
      refused: ["b.txt: accept", "c.png: maxSize"],
    });
  });

  it("fills the list up to maxFiles; a refused file takes no place", () => {
    const files = given(file("a.txt"), file("b.png"), file("c.png"), file("d.png"));
    expect(judge(files, { accept: ".png", maxFiles: 3 }, 1)).toEqual({
      added: ["b.png", "c.png"],
      refused: ["a.txt: accept", "d.png: maxFiles"],
    });
  });

  it("without multiple: one file, whatever is there; several or a folder are refused", () => {
    const one = { multiple: false, maxFiles: 1 };
    expect(judge(given(file("a")), one, 1)).toEqual({ added: ["a"], refused: [] });
    expect(judge(given(file("a"), file("b")), one)).toEqual({
      added: [],
      refused: ["a: multiple", "b: multiple"],
    });
    expect(judge([{ folder: "photos" }], one)).toEqual({ added: [], refused: ["photos: folder"] });
  });
});

describe("the default strings (file-upload.md 11)", () => {
  const text = (event: Parameters<typeof defaultAnnouncement>[0]) =>
    defaultAnnouncement(event, limits({ maxSize: 10_000_000, maxFiles: 3 }));
  const refusal = (reason: "accept" | "maxSize" | "maxFiles" | "multiple" | "folder") =>
    text({ type: "refused", refused: [{ name: "big.mov", size: 1, type: "", reason }] });

  it("names one file and counts several", () => {
    expect(text({ type: "added", files: [file("report.pdf")] })).toBe("report.pdf added");
    expect(text({ type: "added", files: [file("a"), file("b")] })).toBe("2 files added");
    expect(text({ type: "removed", files: [file("report.pdf")] })).toBe("report.pdf removed");
  });

  it("says why a file was not added", () => {
    expect(refusal("maxSize")).toBe("big.mov was not added: larger than 10 MB");
    expect(refusal("accept")).toBe("big.mov was not added: files of this type are not accepted");
    expect(refusal("maxFiles")).toBe("big.mov was not added: no more than 3 files can be added");
    expect(refusal("multiple")).toBe("big.mov was not added: only one file can be added");
    expect(refusal("folder")).toBe("big.mov was not added: folders are not accepted");
  });

  it("sums the uploads up", () => {
    const sum = (uploaded: number, failed: number) => text({ type: "uploaded", uploaded, failed });
    expect(sum(3, 0)).toBe("3 files uploaded");
    expect(sum(2, 1)).toBe("2 files uploaded, 1 not uploaded");
    expect(sum(0, 1)).toBe("1 file not uploaded");
  });
});
