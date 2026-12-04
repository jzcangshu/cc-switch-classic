import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("system language subtag boundaries", () => {
  it.each([
    ["zh", "zh"],
    ["zh-CN", "zh"],
    ["zh-TW", "zh-TW"],
    ["zh-TW-u-nu-hanidec", "zh-TW"],
    ["zh-HK", "zh-TW"],
    ["zh-MO", "zh-TW"],
    ["zh-Hant-TW", "zh-TW"],
    ["zh-Hans-CN", "zh"],
    ["ja", "ja"],
    ["ja-JP", "ja"],
    ["tr", "en"],
    ["tr-TR", "en"],
    ["ru", "en"],
    ["ru-RU", "en"],
    ["rue", "en"],
    ["rup-RO", "en"],
    ["en", "en"],
    ["en-US", "en"],
    ["zha", "en"],
    ["zhb-CN", "en"],
    ["jam", "en"],
    ["trv-TW", "en"],
    ["zh-hantx", "zh"],
    ["zh-hkx", "zh"],
  ])("maps %s to %s on first launch", async (language, expected) => {
    vi.stubGlobal("navigator", { language });
    // 语言包按需加载：初始语言要等异步 init 完成才落到 i18n.language 上
    const { default: i18n, i18nReady } = await import("@/i18n");
    await i18nReady;
    expect(i18n.language).toBe(expected);
  });
});
