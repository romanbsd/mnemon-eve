import type { EdgeType, RecallIntent } from "../types.js";
import {
	ENTITY_TERMS,
	INTENT_WEIGHTS,
	QUESTION_FORMS,
	TRAVERSAL_LIMITS,
	WHEN_TERMS,
	WHY_TERMS,
} from "./constants.js";

// \b only knows ASCII. Marks and joiners stay attached to their word, and any
// letter next to a term makes it part of a longer word ("ékapan", "why中文").
const WORD = "[\\p{L}\\p{M}\\p{N}_\\u200c\\u200d]";

function wholeWords(source: string): string {
	return `(?<!${WORD})(?:${source})(?!${WORD})`;
}

// One alternation per list, like Go's regexp: matches never overlap, so
// "tell me about" counts once, not also as "about".
export function termPattern(terms: readonly string[]): RegExp {
	const ascii = terms.filter((t) => /^[\x20-\x7e]+$/.test(t));
	const other = terms.filter((t) => !ascii.includes(t));
	// An empty alternative would match everywhere, so leave empty lists out.
	const parts = [...other];
	if (ascii.length > 0) parts.unshift(wholeWords(ascii.join("|")));
	return parts.length > 0 ? new RegExp(parts.join("|"), "gu") : /(?!)/g;
}

const WHY = termPattern(WHY_TERMS);
const WHEN = termPattern(WHEN_TERMS);
const ENTITY = termPattern(ENTITY_TERMS);

function countTerms(query: string, pattern: RegExp): number {
	return query.match(pattern)?.length ?? 0;
}

const QUESTIONS = (["WHY", "WHEN", "ENTITY"] as const).map((intent) => ({
	intent,
	pattern: new RegExp(
		wholeWords(QUESTION_FORMS[intent].join("|").replaceAll(" ", "\\s+")),
		"iu",
	),
}));

// A quote after a letter is an apostrophe (qu'est-ce), not an opening quote.
const QUOTED = new RegExp(
	`"[^"]*"|“[^”]*”|«[^»]*»|\`[^\`]*\`|(?<!${WORD})'[^']*'`,
	"gu",
);
// Tatweel, vowel marks, and superscript alif are optional in Arabic.
const ARABIC_MARKS = /\u0640|[\u064b-\u0652]|\u0670/gu;

/** Intents asked for by question forms outside English and Chinese. */
function questionIntents(unquoted: string): RecallIntent[] {
	const text = unquoted.replace(ARABIC_MARKS, "");
	return QUESTIONS.filter((q) => q.pattern.test(text)).map((q) => q.intent);
}

/** Picks an intent from fixed lexical cues; it does not understand language. */
export function detectIntent(query: string): RecallIntent {
	const unquoted = query.replace(QUOTED, " ").trim();
	const [asked, ...others] = questionIntents(unquoted);
	if (asked) {
		// Contradicting cues are not a reliable signal in either direction.
		const text = unquoted.toLowerCase();
		const disputed = Object.entries({ WHY, WHEN, ENTITY }).some(
			([intent, terms]) => intent !== asked && countTerms(text, terms) > 0,
		);
		return others.length > 0 || disputed ? "GENERAL" : asked;
	}
	const q = query.toLowerCase();
	const why = countTerms(q, WHY);
	const when = countTerms(q, WHEN);
	const entity = countTerms(q, ENTITY);
	if (why > when && why > entity && why > 0) {
		return "WHY";
	}
	if (when > why && when > entity && when > 0) {
		return "WHEN";
	}
	if (entity > 0) {
		return "ENTITY";
	}
	return "GENERAL";
}

export function intentWeights(intent: RecallIntent): Record<EdgeType, number> {
	return INTENT_WEIGHTS[intent];
}

export function traversalLimits(intent: RecallIntent): {
	beam: number;
	depth: number;
	visited: number;
} {
	return TRAVERSAL_LIMITS[intent];
}
