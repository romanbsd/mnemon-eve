import { describe, expect, it } from "vitest";

import {
	classifyDiff,
	classifySafeDuplicate,
	applyDiffJudgments,
	classifySuggestion,
	isSafeDuplicate,
} from "../../src/engine/diff.js";

describe("safe duplicate classification", () => {
	it("treats near-verbatim token-equal text as a duplicate", () => {
		expect(
			isSafeDuplicate(
				"Prefer TypeScript for services",
				"Prefer TypeScript for services",
			),
		).toBe(true);
	});

	it("does not discard a longer extension", () => {
		expect(
			isSafeDuplicate(
				"Prefer TypeScript for services because the team already knows it",
				"Prefer TypeScript for services",
			),
		).toBe(false);
	});

	it("does not discard a negated correction", () => {
		expect(
			isSafeDuplicate(
				"Do not use TypeScript for services",
				"Prefer TypeScript for services",
			),
		).toBe(false);
		expect(
			isSafeDuplicate(
				"Do not prefer TypeScript for services",
				"Prefer TypeScript for services",
			),
		).toBe(false);
	});

	it("keeps facts that use the same words differently", () => {
		for (const [a, b] of [
			["Alice reports to Bob", "Bob reports to Alice"],
			["Copy data from staging to production", "Copy data from production to staging"],
			["Retry when latency > 5", "Retry when latency < 5"],
			["The service is in C++", "The service is in C"],
			["Backups are encrypted", "Backups were encrypted"],
		] as const) {
			expect(isSafeDuplicate(a, b), `${a} / ${b}`).toBe(false);
		}
	});

	it("ignores case, spacing, and sentence punctuation", () => {
		expect(
			isSafeDuplicate("  prefer TypeScript,  for services.", "Prefer TypeScript for services"),
		).toBe(true);
	});

	it("picks the first safe candidate", () => {
		const hit = classifySafeDuplicate("alpha beta gamma", [
			{
				id: "1",
				content: "unrelated text here",
				tokenSimilarity: 0.1,
				cosineSimilarity: 0,
			},
			{
				id: "2",
				content: "alpha beta gamma",
				tokenSimilarity: 1,
				cosineSimilarity: 0.99,
			},
		]);
		expect(hit?.id).toBe("2");
	});
});

describe("Go Diff classifier (suggestion only)", () => {
	it("returns ADD below 0.5 and UPDATE at the 0.5 boundary", () => {
		expect(
			classifySuggestion(
				0.3,
				0.3,
				"completely new content",
				"existing different content",
			),
		).toBe("ADD");
		expect(
			classifySuggestion(0.5, 0.5, "some content here", "other content here"),
		).toBe("UPDATE");
	});

	it("returns DUPLICATE only when token similarity is above 0.9 and the text is not an extension", () => {
		expect(
			classifySuggestion(
				0.95,
				0.95,
				"very similar content here",
				"very similar content here indeed",
			),
		).toBe("DUPLICATE");
		expect(
			classifySuggestion(0.9, 0.9, "some content here", "other content here"),
		).toBe("UPDATE");
	});

	it("classifies same-domain rewrites as UPDATE", () => {
		expect(
			classifySuggestion(
				0.7,
				0.7,
				"Go uses SQLite for storage",
				"Go uses PostgreSQL for storage",
			),
		).toBe("UPDATE");
	});

	it("classifies listed negation phrases as CONFLICT even at duplicate token similarity", () => {
		expect(
			classifySuggestion(
				0.95,
				0.95,
				"no longer supports Python 2",
				"supports Python 2",
			),
		).toBe("CONFLICT");
	});

	it("classifies listed negation phrases as CONFLICT at similarity >= 0.7", () => {
		expect(
			classifySuggestion(
				0.7,
				0.7,
				"no longer supports Python 2",
				"supports Python 2",
			),
		).toBe("CONFLICT");
		expect(
			classifySuggestion(
				0.7,
				0.7,
				"replaced Flask with FastAPI",
				"uses Flask for API",
			),
		).toBe("CONFLICT");
		expect(classifySuggestion(0.7, 0.7, "不再使用Redis", "使用Redis")).toBe(
			"CONFLICT",
		);
	});

	it("does not treat bare 'not' as CONFLICT", () => {
		expect(
			classifySuggestion(
				0.7,
				0.7,
				"species not recorded at this site",
				"species recorded at Kinabalu",
			),
		).not.toBe("CONFLICT");
	});

	it("treats a negated restatement as CONFLICT, not DUPLICATE", () => {
		const stored = "Production deployment is allowed";
		for (const negated of [
			"Production deployment is not allowed",
			"Production deployment isn't allowed",
			"Production deployment isn’t allowed",
		]) {
			// By tokens, and by embedding alone.
			expect(classifySuggestion(1, 1, negated, stored)).toBe("CONFLICT");
			expect(classifySuggestion(0.4, 0.95, negated, stored)).toBe("CONFLICT");
		}
		expect(classifySuggestion(1, 1, stored, stored)).toBe("DUPLICATE");
	});

	it("reports short and reversed corrections as CONFLICT", () => {
		for (const [stored, next] of [
			// "not" alone exceeds the length allowance for an extension.
			["SSH is allowed", "SSH is not allowed"],
			["We switched from Redis to PostgreSQL", "We switched from PostgreSQL to Redis"],
		] as const) {
			expect(classifyDiff(next, [{ id: "1", content: stored }]).suggestion, next).toBe("CONFLICT");
		}
	});

	it("does not read negation into other words", () => {
		const stored = "Production deployment is allowed";
		for (const text of [
			"Production deployment is allowed Noté",
			"Production deployment is nonetheless allowed",
		]) {
			expect(classifySuggestion(0.95, 0.95, text, stored.padEnd(40, "."))).toBe("DUPLICATE");
		}
	});

	it("never calls a copy of a conflict phrase a CONFLICT", () => {
		const text = "The API no longer supports XML";
		expect(classifySuggestion(1, 1, text, `${text}.`)).toBe("DUPLICATE");
		const [stored, next] = [
			"We no longer use Redis for the cache",
			"We no longer use Redis for our cache",
		];
		expect(classifyDiff(next, [{ id: "1", content: stored }]).suggestion).toBe("DUPLICATE");
	});

	it("ignores conflict phrases when similarity is below 0.7", () => {
		expect(
			classifySuggestion(
				0.6,
				0.6,
				"no longer present at Raub site",
				"butterfly survey Kinabalu",
			),
		).not.toBe("CONFLICT");
	});

	it("picks the strongest match and promotes DUPLICATE over UPDATE", () => {
		const result = classifyDiff(
			"Go uses SQLite for persistent memory storage",
			[
				{
					id: "1",
					content: "Go uses SQLite for persistent memory storage",
					cosineSimilarity: 0,
				},
				{
					id: "2",
					content: "Python machine learning with TensorFlow",
					cosineSimilarity: 0,
				},
			],
		);
		expect(result.suggestion).toBe("DUPLICATE");
		expect(result.matches[0]?.id).toBe("1");
	});

	it("promotes CONFLICT over a lower-ranked DUPLICATE", () => {
		const result = classifyDiff("no longer supports Python 2", [
			{
				id: "1",
				content: "supports Python 2",
				cosineSimilarity: 0.8,
			},
			{
				id: "2",
				content: "no longer supports Python 2",
				cosineSimilarity: 0,
			},
		]);
		expect(result.suggestion).toBe("CONFLICT");
	});
});

describe("diff judgments", () => {
	it("replaces judged suggestions and recomputes the overall one", () => {
		const diff = classifyDiff("Deploy on Fridays is allowed", [
			{ id: "a", content: "Deploy on Fridays is allowed" },
			{ id: "b", content: "Invoices go to finance" },
		]);
		expect(diff.suggestion).toBe("DUPLICATE");
		const judged = applyDiffJudgments(diff, { a: "refines", b: "contradicts" });
		expect(judged.matches.map((m) => [m.id, m.suggestion])).toEqual([
			["a", "UPDATE"],
			["b", "CONFLICT"],
		]);
		expect(judged.suggestion).toBe("CONFLICT");
		const partial = applyDiffJudgments(diff, { a: "unrelated" });
		expect(partial.suggestion).toBe("ADD");
		expect(partial.matches[1]).toEqual(diff.matches[1]);
	});
});
