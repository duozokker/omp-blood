// Test data only, never shipped: runs upstream's own catalog package and prints one digest per provider and way of building,
// so that `bundle_tests` and `build_tests` can compare every bundled model. Full rows for a look at a difference go to $DUMP.
//   bun oracle.ts > digests.txt        (with upstream's packages in a node_modules above this file)
import { getBundledModels, getBundledProviders } from "@oh-my-pi/pi-catalog/models";
import { buildModel } from "@oh-my-pi/pi-catalog/build";
import { appendFileSync } from "node:fs";

const NOW = 1798675200000;
Date.now = () => NOW;

const bits = new DataView(new ArrayBuffer(8));
function canonical(v: any, out: string[]): void {
	if (v === null) out.push("z");
	else if (typeof v === "string") out.push("s", v, "\0");
	else if (typeof v === "boolean") out.push(v ? "t" : "f");
	else if (typeof v === "number") {
		bits.setFloat64(0, v);
		out.push("n", bits.getBigUint64(0).toString(16).padStart(16, "0"));
	} else if (Array.isArray(v)) {
		out.push("[");
		for (const x of v) canonical(x ?? null, out);
		out.push("]");
	} else {
		out.push("{");
		for (const k of Object.keys(v).filter(k => v[k] !== undefined).sort()) {
			out.push(k, "\0");
			canonical(v[k], out);
		}
		out.push("}");
	}
}

function pick(row: any, keys: string[]): any {
	const out: any = {};
	for (const k of keys) if (row[k] !== undefined) out[k] = row[k];
	return out;
}
const PLAIN = ["id", "name", "api", "provider", "baseUrl", "kind", "requestModelId", "providerType", "reasoning", "input", "cost", "contextWindow", "maxTokens"];
const URLS = ["http://127.0.0.1:8080/v1", "https://llm.example.com/v1", "https://api.moonshot.ai/v1", "https://api.z.ai/api/coding/paas/v4", "https://api.deepseek.com", "https://openrouter.ai/api/v1", "https://api.fireworks.ai/inference/v1", "https://api.x.ai/v1", "https://dashscope.aliyuncs.com/compatible-mode/v1", "http://192.168.1.4:1234/v1", "https://bedrock-runtime.us-east-1.amazonaws.com/anthropic", "https://foo.services.ai.azure.com/anthropic", "https://api.anthropic.com", "https://api.openai.com/v1", "https://integrate.api.nvidia.com/v1", "https://api.venice.ai/api/v1", "https://opencode.ai/zen/v1", "https://api.xiaomimimo.com/v1"];
const APIS = ["openai-completions", "anthropic-messages", "openai-responses", "openrouter", "bedrock-converse-stream", "google-generative-ai", "ollama-chat"];
const ways: Record<string, (row: any, i: number) => any> = {
	bundled: row => row,
	plain: row => buildModel(pick(row, PLAIN)),
	bare: row => buildModel({ ...pick(row, ["id", "name", "api", "provider", "baseUrl", "input"]), cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: null, maxTokens: null } as any),
	explicit: row => buildModel({ ...pick(row, [...PLAIN, "thinking"]), compat: pick(row.compat ?? {}, ["supportsReasoningEffort", "thinkingFormat", "reasoningEffortMap", "supportsStrictMode", "samplingParameters"]) } as any),
	custom: (row, i) => buildModel({ ...pick(row, ["id", "name", "input", "cost", "contextWindow", "maxTokens"]), provider: "my-proxy", api: APIS[i % APIS.length], baseUrl: URLS[i % URLS.length], reasoning: i % 3 !== 0 } as any),
	rebuilt: row => buildModel(row),
};
for (const provider of getBundledProviders()) {
	const rows = getBundledModels(provider);
	for (const way in ways) {
		const hash = new Bun.CryptoHasher("sha256");
		rows.forEach((row, i) => {
			let built: any;
			try {
				built = ways[way](row, i);
			} catch (e) {
				built = { error: (e as Error).message };
			}
			const out: string[] = [];
			canonical(built, out);
			hash.update(out.join(""));
			if (process.env.DUMP) appendFileSync(`${process.env.DUMP}/${way}.jsonl`, `${JSON.stringify(built)}\n`);
		});
		console.log(`${provider} ${way} ${rows.length} ${hash.digest("hex").slice(0, 16)}`);
	}
}
