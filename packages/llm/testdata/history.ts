// Test data only, never shipped: runs upstream's own `transformMessages` over made-up histories and prints them with the results
// for `history_tests.blood`.   bun history.ts > history.json        (with upstream's packages in a node_modules above this file)
import { transformMessages } from "@oh-my-pi/pi-ai/providers/transform-messages";
import { getBundledModels } from "@oh-my-pi/pi-catalog/models";

let seed = 7;
const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = <T>(list: readonly T[]): T => list[roll(list.length)]!;

const TARGETS = ["anthropic/claude-opus-4-5", "anthropic/claude-opus-4-8", "openai/gpt-5.1", "zai/glm-5.2", "groq/openai/gpt-oss-120b", "mistral/mistral-large-latest", "google/gemini-3-pro-preview", "openrouter/z-ai/glm-5.2", "opencode-go/kimi-k2.6", "opencode-go/deepseek-v4-pro"];
const models: Record<string, any> = {};
for (const key of TARGETS) {
	const [provider, ...rest] = key.split("/");
	const m = (getBundledModels(provider as any) as any[]).find(m => m.id === rest.join("/"));
	if (m) models[key] = Object.fromEntries(["id", "name", "api", "provider", "baseUrl", "reasoning", "input", "identity", "thinking", "compat"].map(k => [k, m[k]]));
}
const names = Object.keys(models);
models["split"] = { ...models["groq/openai/gpt-oss-120b"], compat: { ...models["groq/openai/gpt-oss-120b"].compat, splitToolCalls: true, foldUserAfterToolResult: true } };

const IDS = ["call_a", "call_b", "toolu_01", "call_x|fc_1", "call_x|fc_2", "ünïcode id!", "x".repeat(70), "", "call_a_dup1"];
const NAMES = ["read", "read", "read", "bash", "", "bad name", "power.state"];
const SIGNATURES = [undefined, "sig", "", '{"field":"reasoning_text","reasoningOpaque":"o"}'];
function block(): any {
	switch (roll(9)) {
		case 0: case 1: return { type: "text", text: pick(["hello", " spaced ", "<think>why</think>because", "<think>open"]) };
		case 2: case 3: return { type: "thinking", thinking: pick(["reason", "", "tail \n"]), thinkingSignature: pick(SIGNATURES), summary: pick([true, false, undefined]), narration: pick([true, undefined, undefined]) };
		case 4: return { type: pick(["redactedThinking", "image"]), data: "AAAA", mimeType: "image/png" };
		case 5: return pick([{ type: "fallback", from: { model: "a" }, to: { model: "b" } }, { type: "anthropicServerTool", block: { type: "server_tool_use", id: "s" } }]);
		default: return { type: "toolCall", id: pick(IDS), name: pick(NAMES), arguments: pick([{ path: "a" }, { __parseError: "x", __rawJson: "{" }]), thoughtSignature: pick([undefined, "t"]) };
	}
}
function history(target: string): any[] {
	const out: any[] = [];
	const n = 3 + roll(9);
	for (let t = 1; t <= n; t++) {
		const kind = roll(6);
		if (kind < 1) out.push({ role: pick(["user", "developer"]), content: pick(["hi", [{ type: "text", text: "part" }]]), timestamp: t });
		else if (kind < 4) {
			const from = models[roll(2) ? target : pick(names)];
			out.push({ role: "assistant", content: Array.from({ length: 1 + roll(4) }, block), api: from.api, provider: from.provider, model: from.id, stopReason: pick(["toolUse", "toolUse", "stop", "length", "error", "aborted"]), timestamp: t });
		} else {
			const calls = out.flatMap(m => (m.role === "assistant" ? m.content.filter((b: any) => b.type === "toolCall") : []));
			const id = calls.length && roll(5) ? pick(calls as any[]).id : pick(IDS);
			out.push({ role: "toolResult", toolCallId: id, toolName: "read", content: [{ type: "text", text: `result ${t}` }], isError: roll(3) === 0, timestamp: t });
		}
	}
	return JSON.parse(JSON.stringify(out));
}
Date.now = () => 99;
const cases = [];
const targets = [...names, "split"];
for (let i = 0; i < 100; i++) {
	const model = targets[i % targets.length]!;
	const messages = history(model);
	const result = transformMessages(structuredClone(messages), models[model], undefined, { declaredToolNames: new Set(["power.state"]) });
	cases.push({ model, messages, result });
}
console.log(JSON.stringify({ models, cases }));
