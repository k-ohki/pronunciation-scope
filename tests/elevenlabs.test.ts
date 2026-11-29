import { describe, expect, it } from "vitest";
import { cacheKey, decodePCM16 } from "../src/audio/elevenlabs";

describe("elevenlabs", () => {
  it("キャッシュのキーは mac 版と同じ FNV-1a (文・声・モデルで変わる)", () => {
    // mac/Tests と同じ入力: "v|m|a"
    let h = 0xcbf29ce484222325n;
    for (const b of new TextEncoder().encode("v|m|a")) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
    expect(cacheKey("a", "v", "m")).toBe(h.toString(16).padStart(16, "0"));
    expect(cacheKey("a", "v", "m")).toHaveLength(16);
    expect(cacheKey("b", "v", "m")).not.toBe(cacheKey("a", "v", "m"));
    expect(cacheKey("a", "w", "m")).not.toBe(cacheKey("a", "v", "m"));
    expect(cacheKey("a", "v", "n")).not.toBe(cacheKey("a", "v", "m"));
  });
  it("16bit PCM を -1..1 に変換する", () => {
    const b = new ArrayBuffer(6), v = new DataView(b);
    v.setInt16(0, 16384, true); v.setInt16(2, -32768, true); v.setInt16(4, 0, true);
    expect(Array.from(decodePCM16(b))).toEqual([0.5, -1, 0]);
  });
});
