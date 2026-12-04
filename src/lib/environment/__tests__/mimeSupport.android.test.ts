import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/environment/userAgent", () => ({ IS_ANDROID: true }));

import { isValidImportItem } from "../mimeSupport";

describe("isValidImportItem on Android", () => {
  it("accepts .mp3 files regardless of case", () => {
    expect(isValidImportItem("song.mp3")).toBe(true);
    expect(isValidImportItem("Song.MP3")).toBe(true);
    expect(isValidImportItem("my.favourite.song.mp3")).toBe(true);
  });

  it("rejects every other audio format", () => {
    for (const name of ["a.flac", "a.wav", "a.m4a", "a.ogg", "a.opus", "a.aac"]) {
      expect(isValidImportItem(name)).toBe(false);
    }
  });

  it("lets a real extension decide even when the MIME type says mpeg", () => {
    expect(isValidImportItem("a.flac", "audio/mpeg")).toBe(false);
  });

  it("falls back to the MIME type only for names without an extension", () => {
    expect(isValidImportItem("track", "audio/mpeg")).toBe(true);
    expect(isValidImportItem("track", "audio/mpeg; codecs=mp3")).toBe(true);
    expect(isValidImportItem("track", "audio/flac")).toBe(false);
    expect(isValidImportItem("track")).toBe(false);
  });
});
