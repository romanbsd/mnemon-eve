import { describe, expect, it } from "vitest";

import { tokenize } from "../../src/engine/tokenize.js";

describe("tokenize", () => {
	it("tokenizes English and drops stopwords", () => {
		expect(tokenize("The quick brown fox is fast")).toEqual(
			new Set(["quick", "brown", "fox", "fast"]),
		);
	});

	it("splits on punctuation", () => {
		expect(tokenize("hello, world!")).toEqual(new Set(["hello", "world"]));
	});

	it("treats emoji as a boundary", () => {
		expect(tokenize("hello😀world")).toEqual(new Set(["hello", "world"]));
	});

	it("emits a single Han character as one token", () => {
		expect(tokenize("中")).toEqual(new Set(["中"]));
	});

	it("emits overlapping CJK bigrams", () => {
		expect(tokenize("中文测试")).toEqual(new Set(["中文", "文测", "测试"]));
	});

	it("treats CJK compatibility ideographs as Han", () => {
		expect(tokenize("\uF900")).toEqual(new Set(["\uF900"]));
	});

	it("handles mixed scripts", () => {
		expect(tokenize("Use 中文 in TypeScript")).toEqual(
			new Set(["use", "中文", "typescript"]),
		);
	});

	it("keeps combining marks and joiners inside words", () => {
		expect(tokenize("बिल्ली")).toEqual(new Set(["बिल्ली"]));
		expect(tokenize("বাংলা ভাষা")).toEqual(new Set(["বাংলা", "ভাষা"]));
		expect(tokenize("cafe\u0301")).toEqual(new Set(["cafe\u0301"]));
		expect(tokenize("র\u200d্যালি")).toEqual(new Set(["র\u200d্যালি"]));
	});

	it("adds no tokens for emoji selectors, keycaps, and joiners", () => {
		expect(tokenize("ok \u2764\ufe0f \u26a0\ufe0f 1\ufe0f\u20e3")).toEqual(
			new Set(["ok", "1"]),
		);
		expect(tokenize("\u{1f468}\u200d\u{1f469}")).toEqual(new Set());
	});

	it("returns empty for all-stopword input", () => {
		expect(tokenize("the and or but")).toEqual(new Set());
	});
});
