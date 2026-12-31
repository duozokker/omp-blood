// Test data only, never shipped: upstream's own Anthropic requests for made-up conversations, caught before they leave.
// bun anthropic_bodies.ts > anthropic_bodies.json        (with upstream's packages in a node_modules above this file)
import { streamSimple } from "@oh-my-pi/pi-ai/stream";
import { markPerCallContextMessage } from "@oh-my-pi/pi-ai/utils/block-symbols";
import { getBundledModels } from "@oh-my-pi/pi-catalog/models";

const TARGETS = ["anthropic/claude-haiku-4-5", "anthropic/claude-sonnet-4-5", "anthropic/claude-opus-4-5", "anthropic/claude-sonnet-4-6", "anthropic/claude-opus-4-8", "anthropic/claude-fable-5", "anthropic/claude-sonnet-5-5", "minimax/MiniMax-M2.5", "opencode-go/minimax-m2.5", "umans/umans-coder", "zai/glm-5.2"];
const models: Record<string, any> = {};
for (const key of TARGETS) {
	const [provider, ...rest] = key.split("/");
	const m = (getBundledModels(provider as any) as any[]).find(m => m.id === rest.join("/") && m.api === "anthropic-messages");
	if (m) models[key] = Object.fromEntries(["id", "name", "api", "provider", "baseUrl", "requestModelId", "reasoning", "input", "maxTokens", "headers", "identity", "thinking", "compat"].map(k => [k, m[k]]));
}
const base = models["anthropic/claude-opus-4-8"];
models["loose"] = { ...base, id: "loose", provider: "custom", baseUrl: "https://llm.example.com/v1/", identity: { class: "glm" }, thinking: undefined, compat: { ...base.compat, officialEndpoint: false, firstPartyProvider: false, requiresToolResultId: true, replayUnsignedThinking: true, requiresThinkingPresence: true, supportsMidConversationSystem: true, supportsSamplingParams: true, escapeBuiltinToolNames: true, supportsNoneToolChoice: false, stripThinkingHistory: true } };

const PNG = "iVBORw0KGgo=";
const tools = [
	{ name: "read", description: "Read a file", parameters: { type: "object", properties: { path: { type: "string", description: "Where" }, limit: { type: "integer", minimum: 1 } }, required: ["path"], additionalProperties: false } },
	{ name: "edit", description: "Edit", parameters: { type: "object", properties: { input: { type: "string", minLength: 1 }, mode: { anyOf: [{ type: "string" }, { type: "null" }] }, kind: { enum: ["a", "b"] } }, required: ["input"] } },
	{ name: "odd", description: "", parameters: { type: "object", properties: { "bad name": { type: "string" } } } },
	{ name: "find", description: "Find", parameters: { anyOf: [{ type: "object", properties: { a: { type: "string", pattern: "x" } }, required: ["a"] }, { type: "object", properties: { b: { type: "array", items: { type: "number" }, maxItems: 3 } } }] } },
];
const says = (model: any, content: any[], stopReason = "stop") => ({ role: "assistant", content, api: model.api, provider: model.provider, model: model.id, stopReason, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: {} }, timestamp: 2 });
const result = (id: string, content: any[], isError = false) => ({ role: "toolResult", toolCallId: id, toolName: "read", content, isError, timestamp: 3 });
const text = (t: string) => ({ type: "text", text: t });
const image = (mimeType = "image/png") => ({ type: "image", data: PNG, mimeType });
const call = (id: string, args: any = { path: "a" }) => ({ type: "toolCall", id, name: "read", arguments: args });

const talks: Record<string, (m: any) => any[]> = {
	hello: () => [{ role: "user", content: "hello", timestamp: 1 }],
	loop: m => [
		{ role: "user", content: [text("look"), image()], timestamp: 1 },
		says(m, [{ type: "thinking", thinking: "hm", thinkingSignature: "sig" }, text("reading"), call("toolu_1"), call("toolu_2", { path: "b" })], "toolUse"),
		result("toolu_1", [text("one")]),
		result("toolu_2", [text("broke"), image()], true),
		says(m, [text("done")]),
		{ role: "user", content: [image()], timestamp: 5 },
	],
	unsigned: m => [
		{ role: "user", content: "a", timestamp: 1 },
		says(m, [{ type: "thinking", thinking: "plain" }, text("b")]),
		{ role: "user", content: "c", timestamp: 1 },
		says(m, [text("d"), call("toolu_9")], "toolUse"),
		result("toolu_9", []),
	],
	foreign: () => [
		{ role: "user", content: "a", timestamp: 1 },
		says({ api: "openai-responses", provider: "openai", id: "gpt-5.1" }, [{ type: "thinking", thinking: "gpt thought", thinkingSignature: "{}" }, text("b"), call("call_1|fc_1")], "toolUse"),
		result("call_1|fc_1", [text(" ")], true),
		{ role: "developer", content: [text("note")], timestamp: 4 },
	],
	developer: m => [
		{ role: "user", content: "a", timestamp: 1 },
		{ role: "developer", content: "be brief", attribution: "agent", timestamp: 2 },
		says(m, [{ type: "redactedThinking", data: "zz" }, text("ok")]),
		{ role: "user", content: [text(""), text("next"), image("image/bmp")], timestamp: 4 },
		says(m, [text("trailing")]),
	],
	media: m => [
		{ role: "user", content: [{ ...image(), url: "https://x.example/a.png" }, { ...image(), providerFile: { provider: "anthropic", id: "file_1" } }, image("image/JPG")], timestamp: 1 },
		says(m, [{ type: "anthropicServerTool", block: { type: "server_tool_use", id: "srv_1", name: "web_search", input: { q: "a" } } }, { type: "anthropicServerTool", block: { type: "web_search_tool_result", tool_use_id: "srv_1", content: [] } }, text("found")]),
		{ role: "user", content: "and", timestamp: 2 },
		{ role: "developer", content: "only now", perCall: true, attribution: "agent", timestamp: 3 },
	],
	bitmap: m => [{ role: "user", content: "a", timestamp: 1 }, says(m, [text("b")]), { role: "user", content: [text("see"), image("image/bmp")], timestamp: 2 }],
	fallback: m => [
		{ role: "user", content: "a", timestamp: 1 },
		says(m, [{ type: "thinking", thinking: "one", thinkingSignature: "s1" }, { type: "fallback", from: { model: "x" }, to: { model: "y" } }, { type: "thinking", thinking: "two", thinkingSignature: "s2" }, text("b")]),
		{ role: "user", content: "c", timestamp: 2 },
	],
	silent: () => [{ role: "user", content: " ", timestamp: 1 }],
	long: m => Array.from({ length: 65 }, (_, i) => (i % 2 ? says(m, [text(`answer ${i}`)]) : { role: "user", content: `turn ${i}`, timestamp: i })),
};
const settings: Record<string, any> = {
	plain: {},
	high: { reasoning: "high", temperature: 0.5, topP: 0.9, topK: 5 },
	low: { reasoning: "low", maxTokens: 2000, cacheRetention: "long", stopSequences: ["a", "b", "c", "d", "e"] },
	off: { disableReasoning: true, temperature: 0.5, cacheRetention: "none", maxTokens: 100 },
	forced: { reasoning: "medium", toolChoice: { type: "tool", name: "read" }, hideThinkingSummary: true },
	none: { toolChoice: "none", serviceTier: "priority"},
	budget: { reasoning: "high", thinkingBudgets: { high: 3000 }, maxTokens: 500, fallbacks: [{ model: "claude-opus-4-5", output_config: { effort: "low" } }], taskBudget: { type: "tokens", total: 50000 } },
};

async function plain(body: any, encoding?: string): Promise<string> {
	if (typeof body === "string") return body;
	const bytes = new Uint8Array(await new Response(body).arrayBuffer());
	return new TextDecoder().decode(encoding === "gzip" ? Bun.gunzipSync(bytes) : encoding === "zstd" ? Bun.zstdDecompressSync(bytes) : bytes);
}
async function caught(model: any, messages: any[], options: any, withTools: boolean) {
	let seen: any;
	for (const m of messages) if (m.perCall) { delete m.perCall; markPerCallContextMessage(m); }
	const context: any = { systemPrompt: ["You are helpful.", "<project-context>\nx"], messages, ...(withTools && { tools }) };
	const fetch = async (url: any, init: any) => {
		const headers = Object.fromEntries(new Headers(init?.headers ?? url.headers));
		seen ??= { url: String(url.url ?? url), headers, body: JSON.parse(await plain(init.body, headers["content-encoding"])) };
		return new Response('{"type":"error","error":{"type":"invalid_request_error","message":"stop"}}', { status: 400, headers: { "content-type": "application/json" } });
	};
	const stop = new AbortController();
	let running: Promise<any>;
	try {
		running = streamSimple(model, context, { apiKey: "test-key", sessionId: "s-1", ...options, fetch, signal: stop.signal } as any).result();
	} catch (error: any) {
		return { error: error.message };
	}
	// The first request is all that counts; upstream would go on trying.
	const answer: any = await Promise.race([running.catch(error => ({ errorMessage: error.message })), (async () => { for (let i = 0; i < 200 && !seen; i++) await Bun.sleep(10); })()]);
	stop.abort();
	running.catch(() => {});
	return seen ?? { error: answer?.errorMessage ?? "nothing sent" };
}
const cases: Promise<any>[] = [];
let n = 0;
for (const model of Object.keys(models)) for (const talk of Object.keys(talks)) {
	const setting = Object.keys(settings)[n++ % 7]!;
	const messages = JSON.parse(JSON.stringify(talks[talk]!(models[model])));
	cases.push(caught({ ...models[model] }, structuredClone(messages), settings[setting], talk !== "hello").then(out => ({ model, talk, setting, messages, ...out })));
}
for (const talk of ["media", "bitmap", "fallback", "silent"]) for (const model of ["anthropic/claude-opus-4-8", "loose"]) for (const setting of ["high", "budget"]) {
	const messages = JSON.parse(JSON.stringify(talks[talk]!(models[model])));
	cases.push(caught({ ...models[model] }, structuredClone(messages), settings[setting], true).then(out => ({ model, talk, setting, messages, ...out })));
}
for (const setting of Object.keys(settings)) for (const model of ["anthropic/claude-haiku-4-5", "anthropic/claude-opus-4-8", "loose"]) {
	const messages = JSON.parse(JSON.stringify(talks.loop!(models[model])));
	cases.push(caught({ ...models[model] }, structuredClone(messages), settings[setting], true).then(out => ({ model, talk: "loop", setting, messages, ...out })));
}
console.log(JSON.stringify({ models, settings, tools, cases: await Promise.all(cases) }));
process.exit(0);
