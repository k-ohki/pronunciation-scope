import { defineConfig } from "vitest/config";

// 相対パスでビルドするので、GitHub Pages のサブパス (/pronunciation-scope/) でもそのまま動く
export default defineConfig({
  base: "./",
  build: { target: "es2022" },
  test: { include: ["tests/**/*.test.ts"] },
});
