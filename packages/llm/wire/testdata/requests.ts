// Test data only, never shipped: asks upstream's own `streamSimple` for made-up conversations, catches the requests before they
// leave and prints them for `requests_tests.blood`.
//   bun requests.ts > requests.json        (with upstream's packages in a node_modules above this file)
import { streamSimple } from "@oh-my-pi/pi-ai/stream";
import { buildModel } from "@oh-my-pi/pi-catalog/build";
import { getBundledModels } from "@oh-my-pi/pi-catalog/models";

let seed = 5;
const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = <T>(list: readonly T[]): T => list[roll(list.length)]!;
Date.now = () => 99;
for (const k of Object.keys(process.env)) if (/AWS|KIRO|GOOGLE|OLLAMA|GEMINI|AZURE|OPENAI/.test(k)) delete process.env[k];

const TARGETS = [
	"google/gemini-2.5-flash", "google/gemini-2.5-pro", "google/gemini-3-pro-preview", "google/gemini-3.5-flash", "google-vertex/gemini-3.1-pro-preview", "google-vertex/gemini-4-carbon",
	"amazon-bedrock/anthropic.claude-opus-4-8", "amazon-bedrock/anthropic.claude-sonnet-5-5", "amazon-bedrock/au.anthropic.claude-haiku-4-5-20251001-v1:0", "amazon-bedrock/apac.amazon.nova-pro-v1:0", "amazon-bedrock/deepseek.v3.2", "amazon-bedrock/anthropic.claude-3-haiku-20240307-v1:0",
	"ollama-cloud/glm-5.2", "ollama-cloud/kimi-k2.6", "ollama-cloud/gpt-oss:120b",
];
// Kiro's models are listed by its service, so upstream bundles none.
const kiro = (id: string, thinking: any) => ({ id, name: id, api: "kiro-api", provider: "kiro", baseUrl: "https://runtime.us-east-1.kiro.dev/", reasoning: Boolean(thinking), input: ["text", "image"], contextWindow: 200000, maxTokens: 32000, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, ...(thinking && { thinking }) });
const LISTED = [
	kiro("claude-kiro", { mode: "anthropic-adaptive", efforts: ["low", "medium", "high"], defaultLevel: "high", supportsDisplay: true, suppressWhenOff: true }),
	kiro("gpt-kiro", { mode: "effort", efforts: ["minimal", "low", "high"], defaultLevel: "high", effortMap: { minimal: "none" }, requiresEffort: true }),
	kiro("plain-kiro", undefined),
];
const models: Record<string, any> = {};
const whole: Record<string, any> = {};
for (const key of [...TARGETS, ...LISTED.map(m => `kiro/${m.id}`)]) {
	const at = key.indexOf("/");
	const listed = LISTED.find(m => `kiro/${m.id}` === key);
	const m: any = listed ? buildModel(listed as any) : (getBundledModels(key.slice(0, at) as any) as any[]).find(m => m.id === key.slice(at + 1));
	if (!m) throw new Error(`no ${key}`);
	whole[key] = m;
	const { id, name, api, provider, baseUrl, requestModelId, reasoning, input, maxTokens, contextWindow, omitMaxOutputTokens, identity, thinking, compat, promptCache } = m;
	models[key] = JSON.parse(JSON.stringify({ id, name, api, provider, baseUrl, requestModelId, reasoning, input, maxTokens, contextWindow, omitMaxOutputTokens, identity, thinking, compat, promptCache }));
}
const names = Object.keys(models);
const TOOLS = [
	{ name: "read", description: "Reads.", parameters: { type: "object", properties: { path: { type: "string" }, line: { type: "integer", minimum: 1 } }, required: ["path"], additionalProperties: false } },
	{ name: "bash", description: "Runs.", parameters: { type: "object", properties: { command: { type: "string", description: "Line." } }, required: ["command"] } },
];
const IMAGE = { type: "image", data: "aW1n", mimeType: "image/png" };
const text = () => ({ type: "text", text: pick(["hello", " spaced ", "two\nlines", " "]) });
function block(n: number): any {
	switch (roll(6)) {
		case 0: case 1: return text();
		case 2: return { type: "thinking", thinking: pick(["reason", "", "tail \n"]), thinkingSignature: pick([undefined, "c2ln", "not base64!"]) };
		default: return { type: "toolCall", id: pick([`call_${n}`, `toolu.${n}`, `call_${n}|fc_${n}`]), name: pick(["read", "bash"]), arguments: pick([{ path: "a" }, {}]), thoughtSignature: pick([undefined, "c2ln"]) };
	}
}
function conversation(target: string): any[] {
	const out: any[] = [{ role: "user", content: "Begin.", timestamp: 1 }];
	let n = 0;
	for (let t = 2, end = 3 + roll(6); t < end; t++) {
		if (roll(3) === 0) { out.push({ role: pick(["user", "user", "developer"]), content: pick([[text()], [text(), IMAGE], "more"]), attribution: pick(["user", "agent"]), timestamp: t }); continue; }
		const from = models[roll(3) ? target : pick(names)];
		const content = Array.from({ length: 1 + roll(4) }, () => block(++n));
		const calls = content.filter(b => b.type === "toolCall");
		out.push({ role: "assistant", content, api: from.api, provider: from.provider, model: from.id, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: calls.length ? "toolUse" : "stop", timestamp: t });
		for (const c of roll(2) ? calls : calls.reverse()) if (roll(8)) out.push({ role: "toolResult", toolCallId: c.id, toolName: c.name, content: pick([[{ type: "text", text: "done" }], [{ type: "text", text: "seen" }, IMAGE], []]), isError: roll(4) === 0, timestamp: t });
	}
	if (out.at(-1).role === "assistant" && !out.at(-1).content.some((b: any) => b.type === "toolCall")) out.push({ role: "user", content: "Go on.", timestamp: 90 });
	return JSON.parse(JSON.stringify(out));
}
function options(model: any): any {
	const o: any = {};
	const efforts = model.thinking?.efforts ?? [];
	if (efforts.length && roll(3)) o.reasoning = pick(efforts);
	else if (roll(3) === 0) o.disableReasoning = true;
	if (roll(3)) o.maxTokens = pick([500, 9000, 40000]);
	if (roll(4) === 0) o.temperature = 0.5;
	if (roll(5) === 0) o.topP = 0.25;
	if (roll(5) === 0) o.topK = 7;
	if (roll(4) === 0) o.toolChoice = pick(["none", "required", { type: "function", name: "read" }]);
	if (roll(4) === 0) o.cacheRetention = pick(["none", "long"]);
	if (roll(5) === 0) o.hideThinkingSummary = true;
	return o;
}
const cases: any[] = [];
for (let i = 0; i < names.length * 12; i++) {
	const model = names[i % names.length]!;
	const c: any = { model, messages: conversation(model), options: options(models[model]) };
	if (roll(3)) c.tools = TOOLS;
	if (roll(3)) c.system = pick([["Be brief."], ["Be brief.", "Be kind."]]);
	let caught: any;
	const fetch = async (url: any, init: any) => {
		caught ??= { url: String(url), body: JSON.parse(typeof init.body === "string" ? init.body : new TextDecoder().decode(init.body)) };
		return new Response('{"error":{"message":"caught"}}', { status: 400 });
	};
	const reply = await streamSimple(whole[model], { systemPrompt: c.system, messages: structuredClone(c.messages), tools: c.tools } as any, { ...c.options, apiKey: model.startsWith("kiro/") ? "ksk_k" : "k", sessionId: "s", fetch } as any).result();
	for (const m of c.messages) delete m.usage;
	// Ollama: upstream strips thinking from the history but leaves an empty text behind; the port leaves nothing.
	for (const m of caught?.body.messages ?? []) if (m.thinking === "") delete m.thinking;
	Object.assign(c, caught ?? { error: reply.errorMessage });
	cases.push(c);
}
console.log(JSON.stringify({ models, cases }));
