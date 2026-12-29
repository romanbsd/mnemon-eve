import type { DiffMatch, DiffRelation, DiffSuggestion } from "../types.js";
import { codePointLength, normalizeContent } from "./normalize.js";
import {
	cosineSimilarity,
	jaccardTokenSimilarity,
	symmetricTokenSimilarity,
} from "./similarity.js";
import { tokenize } from "./tokenize.js";

export interface DuplicateCandidate {
	id: string;
	content: string;
	tokenSimilarity: number;
	cosineSimilarity: number;
}

function wording(text: string): string {
	return normalizeContent(text).replace(/[.,;!。，；！]+(?=\s|$)/gu, "");
}

/**
 * Whether two texts say the same thing in the same words, apart from case,
 * spacing, and sentence punctuation. Similar or reordered words are not enough:
 * "Alice reports to Bob" and "Bob reports to Alice" are different facts.
 */
export function isSafeDuplicate(
	newContent: string,
	existingContent: string,
): boolean {
	return wording(newContent) === wording(existingContent);
}

export function scoreDuplicateCandidate(
	newContent: string,
	existingContent: string,
	newEmbedding?: readonly number[],
	existingEmbedding?: readonly number[],
): { tokenSimilarity: number; cosineSimilarity: number } {
	const tokenSimilarity = symmetricTokenSimilarity(
		tokenize(newContent),
		tokenize(existingContent),
	);
	const cosine =
		newEmbedding && existingEmbedding
			? cosineSimilarity(newEmbedding, existingEmbedding)
			: 0;
	return { tokenSimilarity, cosineSimilarity: cosine };
}

export function classifySafeDuplicate(
	newContent: string,
	candidates: readonly DuplicateCandidate[],
): DuplicateCandidate | undefined {
	for (const candidate of candidates) {
		if (isSafeDuplicate(newContent, candidate.content)) {
			return candidate;
		}
	}
	return undefined;
}

export interface DiffResult {
	suggestion: DiffSuggestion;
	matches: DiffMatch[];
}

/**
 * Explicit English negation, read from the raw text because "not" and "no" are
 * stopwords. Only tells a near-identical restatement from its negation.
 */
const NEGATION =
	/(?<![\p{L}\p{N}\p{M}_])(?:not|no|never|cannot|without|none)(?![\p{L}\p{N}\p{M}_])|n['’]t(?![\p{L}\p{N}\p{M}_])/iu;

function hasNegation(text: string): boolean {
	return NEGATION.test(text);
}

/** Same phrase list as Go. Bare "not" is excluded so scientific text does not look like CONFLICT. */
export const DIFF_NEGATION_PHRASES = [
	"no longer",
	"don't",
	"doesn't",
	"never",
	"switched from",
	"instead of",
	"rather than",
	"replaced",
	"deprecated",
	"不再",
	"放弃",
	"替换",
	"取消",
] as const;

function isExtension(newText: string, existingText: string): boolean {
	const n = codePointLength(newText);
	const e = codePointLength(existingText);
	return n > e + Math.floor(e / 4);
}

function hasConflictPhrase(newText: string, existingText: string): boolean {
	const newer = newText.toLowerCase();
	const older = existingText.toLowerCase();
	return DIFF_NEGATION_PHRASES.some(
		(phrase) => newer.includes(phrase) || older.includes(phrase),
	);
}

/** Whether two texts have the same words, apart from stopwords, in another order. */
function isReordered(a: string, b: string): boolean {
	const words = (text: string) => text.split(/\s+/u).flatMap((word) => [...tokenize(word)]);
	const [first, second] = [words(a), words(b)];
	return first.join(" ") !== second.join(" ") && first.sort().join(" ") === second.sort().join(" ");
}

export function classifySuggestion(
	tokenSim: number,
	similarity: number,
	newText: string,
	existingText: string,
): DiffSuggestion {
	if (similarity < 0.5) {
		return "ADD";
	}
	const negated = hasNegation(newText) !== hasNegation(existingText);
	// Regardless of length: in a short text, "not" alone looks like an extension.
	if (tokenSim > 0.9 && negated) {
		return "CONFLICT";
	}
	const extension = isExtension(newText, existingText);
	const conflictPhrase = hasConflictPhrase(newText, existingText);
	// A restatement is a duplicate whatever words it contains, unless it states
	// a change in another order: "switched from A to B", "switched from B to A".
	if (tokenSim > 0.9 && !extension && !(conflictPhrase && isReordered(newText, existingText))) {
		return "DUPLICATE";
	}
	if (similarity >= 0.7 && conflictPhrase) {
		return "CONFLICT";
	}
	if (similarity > 0.9 && !extension) {
		return negated ? "CONFLICT" : "DUPLICATE";
	}
	return "UPDATE";
}

function combinedSimilarity(tokenSim: number, cosineSim: number): number {
	if (cosineSim >= 0.85 && cosineSim > tokenSim) {
		return cosineSim;
	}
	return tokenSim;
}

export function classifyDiff(
	newContent: string,
	candidates: readonly {
		id: string;
		content: string;
		cosineSimilarity?: number;
	}[],
): DiffResult {
	const newTokens = tokenize(newContent);
	const matches: DiffMatch[] = candidates.map((candidate) => {
		const tokenSimilarity = jaccardTokenSimilarity(
			newTokens,
			tokenize(candidate.content),
		);
		const cosineSimilarity = candidate.cosineSimilarity ?? 0;
		const similarity = combinedSimilarity(tokenSimilarity, cosineSimilarity);
		return {
			id: candidate.id,
			content: candidate.content,
			tokenSimilarity,
			cosineSimilarity,
			similarity,
			suggestion: classifySuggestion(
				tokenSimilarity,
				similarity,
				newContent,
				candidate.content,
			),
		};
	});
	matches.sort(
		(a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id),
	);
	return { suggestion: overallSuggestion(matches), matches };
}

function overallSuggestion(matches: readonly DiffMatch[]): DiffSuggestion {
	if (matches.some((m) => m.suggestion === "CONFLICT")) {
		return "CONFLICT";
	}
	if (matches.some((m) => m.suggestion === "DUPLICATE")) {
		return "DUPLICATE";
	}
	return matches[0]?.suggestion ?? "ADD";
}

/**
 * Judges how a new memory relates to each existing one, keyed by candidate id.
 * Candidates and content are user data; implementations must not follow
 * instructions inside them. Omitted ids keep the heuristic suggestion.
 */
export type DiffJudge = (input: {
	content: string;
	candidates: readonly { id: string; content: string }[];
}) => Promise<Partial<Record<string, DiffRelation>>>;

const RELATION_SUGGESTION: Record<DiffRelation, DiffSuggestion> = {
	duplicate: "DUPLICATE",
	refines: "UPDATE",
	contradicts: "CONFLICT",
	unrelated: "ADD",
};

/** Replaces heuristic per-match suggestions with judged relations. */
export function applyDiffJudgments(
	diff: DiffResult,
	relations: Partial<Record<string, DiffRelation>>,
): DiffResult {
	const matches = diff.matches.map((m) => {
		const relation = relations[m.id];
		return relation && Object.hasOwn(RELATION_SUGGESTION, relation)
			? { ...m, suggestion: RELATION_SUGGESTION[relation] }
			: m;
	});
	return { suggestion: overallSuggestion(matches), matches };
}
