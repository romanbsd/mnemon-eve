import { describe, expect, it } from "vitest";

import { detectIntent, termPattern } from "../../src/engine/intent.js";

describe("detectIntent", () => {
	it("detects WHY when it strictly leads", () => {
		expect(detectIntent("why did we decide this")).toBe("WHY");
	});

	it("detects WHEN when it strictly leads", () => {
		expect(detectIntent("when did this happen in the timeline")).toBe("WHEN");
	});

	it("detects ENTITY when those terms appear and WHY/WHEN do not win", () => {
		expect(detectIntent("tell me about PostgreSQL")).toBe("ENTITY");
	});

	it("returns GENERAL on ties and empty signal", () => {
		expect(detectIntent("why when")).toBe("GENERAL");
		expect(detectIntent("remember the meeting notes")).toBe("GENERAL");
	});

	it("detects CJK WHY", () => {
		expect(detectIntent("为什么选择这个")).toBe("WHY");
	});

	it("counts overlapping terms once, like Go", () => {
		// "tell me about" is one ENTITY hit, not two, so two WHY terms win.
		expect(detectIntent("why, tell me about the reason")).toBe("WHY");
	});
});

describe("multilingual questions (cases from upstream)", () => {
	it.each([
		["English", "Why did we choose PostgreSQL?", "When did we choose PostgreSQL?", "What is PostgreSQL?"],
		["Mandarin Chinese", "我们为什么选择 PostgreSQL？", "我们什么时候选择了 PostgreSQL？", "PostgreSQL 是什么？"],
		["Hindi", "हमने PostgreSQL क्यों चुना?", "हमने PostgreSQL कब चुना?", "PostgreSQL क्या है?"],
		["Spanish", "¿Por qué elegimos PostgreSQL?", "¿Cuándo elegimos PostgreSQL?", "¿Qué es PostgreSQL?"],
		["Modern Standard Arabic", "لماذا اخترنا PostgreSQL؟", "متى اخترنا PostgreSQL؟", "ما هو PostgreSQL؟"],
		["French", "Pourquoi avons-nous choisi PostgreSQL ?", "Quand avons-nous choisi PostgreSQL ?", "Qu'est-ce que PostgreSQL ?"],
		["Bengali", "আমরা PostgreSQL কেন বেছে নিয়েছি?", "আমরা কখন PostgreSQL বেছে নিয়েছি?", "PostgreSQL কী?"],
		["Portuguese", "Por que escolhemos PostgreSQL?", "Quando escolhemos PostgreSQL?", "O que é PostgreSQL?"],
		["Indonesian", "Mengapa kita memilih PostgreSQL?", "Kapan kita memilih PostgreSQL?", "Apa itu PostgreSQL?"],
		["Russian", "Почему выбрали PostgreSQL?", "Когда выбрали PostgreSQL?", "Что такое PostgreSQL?"],
		["German", "Warum haben wir PostgreSQL gewählt?", "Wann haben wir PostgreSQL gewählt?", "Was ist PostgreSQL?"],
	])("detects %s questions", (_language, why, when, entity) => {
		expect(detectIntent(why)).toBe("WHY");
		expect(detectIntent(when)).toBe("WHEN");
		expect(detectIntent(entity)).toBe("ENTITY");
	});

	it.each([
		["我們為什麼選擇 PostgreSQL？", "WHY"],
		["我們為甚麼選擇 PostgreSQL？", "WHY"],
		["我們什麼時候選擇 PostgreSQL？", "WHEN"],
		["何時修改 PostgreSQL？", "WHEN"],
		["PostgreSQL 是什麼？", "ENTITY"],
		["介紹 PostgreSQL", "ENTITY"],
		["हमने PostgreSQL क्यूँ चुना?", "WHY"],
		["PostgreSQL किसलिए?", "WHY"],
		["वह कौन हैं?", "ENTITY"],
		["¿POR QUÉ PostgreSQL?", "WHY"],
		["¿Por que\u0301 PostgreSQL?", "WHY"],
		["¿Cua\u0301ndo PostgreSQL?", "WHEN"],
		["¿Quién es Ana?", "ENTITY"],
		["¿Que\u0301\u00a0es\tPostgreSQL?", "ENTITY"],
		["لِمَاذَا اخترنا PostgreSQL؟", "WHY"],
		["مَتَى اخترنا PostgreSQL؟", "WHEN"],
		["ما هِيَ PostgreSQL؟", "ENTITY"],
		["لـماذا PostgreSQL؟", "WHY"],
		["Qu’est-ce que PostgreSQL ?", "ENTITY"],
		["Qu'est ce que PostgreSQL ?", "ENTITY"],
		["C’est quoi PostgreSQL ?", "ENTITY"],
		["Qui est Alice ?", "ENTITY"],
		["Qu'est-ce que 'quand' dans PostgreSQL ?", "ENTITY"],
		["PostgreSQL কবে?", "WHEN"],
		["PostgreSQL কি? ", "ENTITY"],
		["রহিম কে?", "ENTITY"],
		["PostgreSQL por quê?", "WHY"],
		["PostgreSQL por que\u0302?", "WHY"],
		["O que e\u0301 PostgreSQL?", "ENTITY"],
		["Quem é Maria?", "ENTITY"],
		["Kenapa PostgreSQL?", "WHY"],
		["Siapa itu Alice?", "ENTITY"],
		["ПОЧЕМУ PostgreSQL?", "WHY"],
		["Зачем PostgreSQL?", "WHY"],
		["Кто такая Алиса?", "ENTITY"],
		["Wieso PostgreSQL?", "WHY"],
		["Weshalb PostgreSQL?", "WHY"],
		["Wer ist Alice?", "ENTITY"],
	])("detects %s as %s", (query, intent) => {
		expect(detectIntent(query)).toBe(intent);
	});

	it("falls back to GENERAL for unsupported forms, partial words, and quoted cues", () => {
		for (const query of [
			"", "PostgreSQL index tuning", "PostgreSQL 索引调优", "PostgreSQL इंडेक्स सुधार",
			"Índices de PostgreSQL", "فهارس PostgreSQL", "Index PostgreSQL", "PostgreSQL সূচক",
			"Índices do PostgreSQL", "Indeks PostgreSQL", "Индексы PostgreSQL", "PostgreSQL Indizes",
			"क्या PostgreSQL तेज़ है?", "PostgreSQL কি ভালো?", // yes/no, not ENTITY
			"PostgreSQL কীভাবে কাজ করে?", "PostgreSQL কেমন?", // how, outside the supported forms
			"PostgreSQL いつ?", "PostgreSQL kyun?", "لم PostgreSQL", // unsupported forms/scripts
			"екогда", "когдаx", "xकब", "कब्ज", "क्योंकि", "কেননা", "xকেন", "لماذات", "متىx",
			"kapanpun", "bagaimana", "was istanbul", "ékapan", "pourquoix", "когдаé",
			"_kapan", "kapan_", "kapan2", "2kapan", "kapan\u0301", "\u0301kapan",
			"कब\u200d", "\u200cকেন", "why中文", "éwhy", "whyé", "timeé", "describé",
			`The "pourquoi" option`, "The `wann` flag", "The “когда” command", "The «क्यों» token",
			"The 'kapan' flag",
		]) {
			expect(detectIntent(query), query).toBe("GENERAL");
		}
	});

	it("ignores quoted English cues in other languages", () => {
		expect(detectIntent('Qu’est-ce que le champ "when" ?')).toBe("ENTITY");
		expect(detectIntent("Warum heißt das Feld `date`?")).toBe("WHY");
	});

	it("falls back to GENERAL when cues disagree", () => {
		expect(detectIntent("Warum und wann PostgreSQL?")).toBe("GENERAL");
		expect(detectIntent("Pourquoi PostgreSQL, before the release?")).toBe("GENERAL");
	});
});

describe("termPattern", () => {
	it("never matches the empty string when a script list is empty", () => {
		expect("hello why world".match(termPattern(["why"]))).toEqual(["why"]);
		expect("hello 为什么".match(termPattern(["为什么"]))).toEqual(["为什么"]);
		expect("hello".match(termPattern([]))).toBeNull();
	});
});
