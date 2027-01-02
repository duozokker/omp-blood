// How events reach the handlers of extensions: order, time limits, and what becomes of several answers.
import { isDeepStrictEqual } from "node:util";
import { createContext, extensions, flushRegistry, reportError, textOf } from "./api.mjs";
import { approvalEvent } from "./running.mjs";
import { logger } from "./sdk.mjs";

/** Limits in milliseconds; omp sets `toolCall` from `extensionHandlers.toolCallTimeoutMs`. */
export const limits = { handler: 30_000, shutdown: 2_000, toolCall: 30_000 };

const TIMED_OUT = Symbol("timed out");
const ABORTED = Symbol("aborted");

/** Gates may ask the person; the time of a dialog does not count against their limit. */
const isGate = type => type === "tool_call" || type === "tool_call_final" || type === "todo_backend_apply" || type.startsWith("session_before_");

/** Races a handler against its limit and against a stop. */
function race(run, limit, outer) {
	return new Promise((resolve, reject) => {
		const own = new AbortController();
		let left = limit;
		let since = 0;
		let timer;
		let paused = 0;
		const finish = (settle, value) => {
			clearTimeout(timer);
			outer?.removeEventListener("abort", stop);
			settle(value);
		};
		const stop = () => {
			own.abort();
			finish(resolve, ABORTED);
		};
		const expire = () => {
			own.abort();
			finish(resolve, TIMED_OUT);
		};
		const start = () => {
			since = performance.now();
			timer = setTimeout(expire, left);
		};
		const budget = {
			pause: () => {
				if (paused++ > 0) return;
				clearTimeout(timer);
				left -= performance.now() - since;
			},
			resume: () => {
				if (--paused === 0) start();
			},
		};
		outer?.addEventListener("abort", stop, { once: true });
		start();
		run(own.signal, budget).then(
			value => finish(resolve, value),
			error => finish(reject, error),
		);
	});
}

/** `failed` makes the answer of a handler that threw (it gets the error) or took too long. */
export async function runHandler(extension, handler, event, { limit = limits.handler, signal, agent, failed } = {}) {
	if (signal?.aborted) return undefined;
	let result;
	try {
		result = await race(
			async (own, budget) => handler(event, createContext({ signal: own, budget: isGate(event.type) ? budget : undefined, agent })),
			limit,
			signal,
		);
	} catch (error) {
		reportError(extension.path, event.type, error);
		return failed?.(`Extension ${extension.path} failed: ${textOf(error)}`, error);
	}
	if (result === ABORTED) return undefined;
	if (result !== TIMED_OUT) return result ?? undefined;
	logger.warn("Extension handler timed out", { extensionPath: extension.path, event: event.type, timeoutMs: limit });
	reportError(extension.path, event.type, `handler timed out after ${limit}ms`);
	return failed?.(`Extension ${extension.path} timed out after ${limit}ms`);
}

/** Calls `each` with every handler of an event, in load order; `true` from it ends the round. */
async function everyHandler(type, each) {
	for (const extension of [...extensions]) {
		for (const handler of extension.handlers.get(type) ?? []) if ((await each(extension, handler)) === true) return;
	}
}

const isText = value => typeof value === "string" && value.trim().length > 0;
function joined(contexts) {
	const kept = new Map();
	for (const text of contexts) if (!kept.has(text.trim())) kept.set(text.trim(), text);
	return kept.size > 0 ? [...kept.values()].join("\n\n") : undefined;
}

// ── Events whose answers count ───────────────────────────────────────────────

async function toolCall(event, scope) {
	const contexts = [];
	let result;
	let input;
	let blocked;
	const shown = JSON.stringify(event.input);
	await everyHandler("tool_call", async (extension, handler) => {
		const answer = await runHandler(extension, handler, event, { ...scope, limit: limits.toolCall, failed: reason => ({ block: true, reason }) });
		if (!answer) return false;
		if (answer.block) {
			blocked = answer;
			return true;
		}
		const { additionalContext, input: next, ...control } = answer;
		if (isText(additionalContext)) contexts.push(additionalContext);
		if (next !== undefined) input = next;
		result = control;
		return false;
	});
	if (blocked) return blocked;
	if (scope.signal?.aborted) return { block: true, reason: "Tool execution was cancelled while an extension handler was pending" };
	const additionalContext = joined(contexts);
	const edited = JSON.stringify(event.input) === shown ? undefined : event.input;
	if (input === undefined && edited === undefined && additionalContext === undefined) return result;
	return { ...result, ...(input !== undefined && { input }), ...(edited !== undefined && { edited }), ...(additionalContext !== undefined && { additionalContext }) };
}

async function finalToolCall(event, scope) {
	let veto;
	await everyHandler("tool_call_final", async (extension, handler) => {
		const answer = await runHandler(extension, handler, structuredClone(event), { ...scope, limit: limits.toolCall, failed: reason => ({ block: true, reason }) });
		if (answer?.block) veto = answer;
		return veto !== undefined;
	});
	return veto;
}

async function toolResult(event, scope) {
	const now = { ...event };
	const contexts = [];
	let modified = false;
	await everyHandler("tool_result", async (extension, handler) => {
		const answer = await runHandler(extension, handler, now, scope);
		if (!answer) return;
		for (const key of ["content", "details", "isError"]) {
			if (answer[key] === undefined) continue;
			now[key] = answer[key];
			modified = true;
		}
		if (isText(answer.additionalContext)) contexts.push(answer.additionalContext);
	});
	const additionalContext = joined(contexts);
	if (!modified) return additionalContext === undefined ? undefined : { additionalContext };
	return { content: now.content, details: now.details, isError: now.isError, additionalContext };
}

const hasContent = message => {
	if (typeof message !== "object" || message === null || typeof message.role !== "string") return false;
	if (!["user", "developer", "assistant", "toolResult", "custom", "hookMessage"].includes(message.role)) return true;
	return typeof message.content === "string" || Array.isArray(message.content);
};

// Inline secret references are atoms in the editor. Only the surrounding text
// belongs in the user text block. Keep the provider copy for context round trips.
function showReferences(message) {
	if (message?.role !== "user" || !Array.isArray(message.content)) return;
	const block = message.content.find(part => part.type === "text");
	if (!block?.text?.includes("$$")) return;
	if (message.richText && !(message.richText.length === 1 && message.richText[0] === block.text)) return;
	const original = block.text;
	const richText = [];
	let from = 0;
	for (const match of original.matchAll(/\$\$((?:[A-Z0-9]+_)?[A-Z0-9]{12}(?::[ULCM])?)\$\$/g)) {
		if (from < match.index) richText.push(original.slice(from, match.index));
		richText.push({ type: "secret", id: "", ref: match[1] });
		from = match.index + match[0].length;
	}
	if (!from) return;
	if (from < original.length) richText.push(original.slice(from));
	message.richText = richText;
	block.text = richText.filter(part => typeof part === "string").join("");
	return { original, shown: block.text, richText: structuredClone(richText) };
}

// Upstream classifies the completed answer after message_end. Earlier
// tool calls and unclassified entries read from an old session stay as-is.
function classified(message) {
	if (message?.role === "assistant" && message.stopReason === "stop" && message.completedAt != null) {
		message.errorId ??= 0;
	}
}

async function context(event, scope) {
	event.messages.forEach(classified);
	const references = event.messages.map(showReferences).filter(Boolean);
	let messages = event.messages;
	let changed = false;
	await everyHandler("context", async (extension, handler) => {
		const before = structuredClone(messages);
		const answer = await runHandler(extension, handler, { type: "context", messages }, scope);
		if (!answer?.messages) {
			// Changes in place count as well: every handler sees one list.
			changed ||= !isDeepStrictEqual(before, messages);
			return;
		}
		const sound = answer.messages.filter(hasContent);
		const lost = answer.messages.length - sound.length;
		if (lost > 0) reportError(extension.path, "context", `context handler returned ${lost} message(s) without valid content; they were not sent`);
		messages = sound;
		changed = true;
	});
	if (!changed) return;
	for (const message of messages) {
		if (message.role !== "user" || !message.richText || !Array.isArray(message.content)) continue;
		const block = message.content.find(part => part.type === "text");
		const saved = references.find(item => item.shown === block?.text && isDeepStrictEqual(item.richText, message.richText));
		if (saved) {
			block.text = saved.original;
			delete message.richText;
		}
	}
	return { messages };
}

async function beforeAgentStart(event, scope) {
	const messages = [];
	let systemPrompt = event.systemPrompt;
	let replaced = false;
	await everyHandler("before_agent_start", async (extension, handler) => {
		const answer = await runHandler(extension, handler, { ...event, systemPrompt }, scope);
		if (answer?.message) messages.push(answer.message);
		if (answer?.systemPrompt === undefined) return;
		systemPrompt = typeof answer.systemPrompt === "string" ? [answer.systemPrompt] : answer.systemPrompt;
		replaced = true;
	});
	if (messages.length === 0 && !replaced) return undefined;
	return { ...(messages.length > 0 && { messages }), ...(replaced && { systemPrompt }) };
}

async function input(event, scope) {
	let { text, images } = event;
	let handled;
	await everyHandler("input", async (extension, handler) => {
		const answer = await runHandler(extension, handler, { ...event, text, images }, scope);
		if (answer?.handled) {
			handled = answer;
			return true;
		}
		if (typeof answer?.text === "string") text = answer.text;
		if (Array.isArray(answer?.images)) images = answer.images;
		return false;
	});
	return handled ?? { ...(text !== event.text && { text }), ...(images !== event.images && { images }) };
}

async function beforeProviderRequest(event, scope) {
	let payload = event.payload;
	await everyHandler("before_provider_request", async (extension, handler) => {
		const answer = await runHandler(extension, handler, { type: event.type, payload }, scope);
		if (answer !== undefined) payload = answer;
	});
	return { payload };
}

/** The first answer wins: `user_bash`, `user_python`. */
const firstAnswer = async (event, scope) => {
	let found;
	await everyHandler(event.type, async (extension, handler) => {
		found = await runHandler(extension, handler, event, scope);
		return Boolean(found);
	});
	return found;
};

async function beforeSubagentSpawn(event, scope) {
	let chosen;
	await everyHandler(event.type, async (extension, handler) => {
		const answer = await runHandler(extension, handler, event, scope);
		if (answer?.block) {
			chosen = answer;
			return true;
		}
		if (answer?.model !== undefined) chosen = { model: answer.model, note: answer.note };
		return false;
	});
	return chosen;
}

async function resourcesDiscover(event, scope) {
	const found = { skillPaths: [], promptPaths: [], themePaths: [] };
	await everyHandler(event.type, async (extension, handler) => {
		const answer = await runHandler(extension, handler, event, scope);
		for (const key of Object.keys(found)) for (const path of answer?.[key] ?? []) found[key].push({ path, extensionPath: extension.path });
	});
	return found;
}

const withoutText = ({ text: _text, textSignature: _signature, ...rest }) => rest;
async function assistantMessage(event, scope) {
	const original = event.message.content;
	let content = structuredClone(original);
	await everyHandler(event.type, async (extension, handler) => {
		const shown = structuredClone(content);
		const answer = await runHandler(extension, handler, { type: event.type, message: { ...structuredClone(event.message), content: shown } }, scope);
		const next = answer?.content;
		if (next === undefined) return;
		const sound =
			Array.isArray(next) &&
			next.length === content.length &&
			next.every((block, at) => {
				const old = content[at];
				if (block?.type !== old.type) return false;
				if (block.type !== "text") return isDeepStrictEqual(block, old);
				return typeof block.text === "string" && isDeepStrictEqual(withoutText(block), withoutText(old));
			});
		if (!sound) {
			const why = "content replacement may only change text in existing blocks; block positions, non-text blocks, and other metadata must remain unchanged";
			reportError(extension.path, event.type, why);
			return;
		}
		// A signature belongs to the text it was made for.
		content = next.map((block, at) => (block.type === "text" && block.text !== original[at].text ? { ...withoutText(block), text: block.text } : original[at]));
	});
	return isDeepStrictEqual(content, original) ? undefined : { content };
}

// Picking a link is a user action. Its owner may open a dialog and wait for an answer.
async function linkActivate(event) {
	const owner = extensions.find(extension => extension.linkSchemes.includes(event.scheme));
	if (!owner) return;
	const context = createContext();
	for (const handler of owner.handlers.get("link_activate") ?? []) {
		try {
			await handler(event, context);
		} catch (error) {
			reportError(owner.path, "link_activate", error);
		}
	}
}

const RULES = {
	link_activate: linkActivate,
	tool_call: toolCall,
	tool_call_final: finalToolCall,
	tool_result: toolResult,
	context,
	before_agent_start: beforeAgentStart,
	input,
	before_provider_request: beforeProviderRequest,
	user_bash: firstAnswer,
	user_python: firstAnswer,
	before_subagent_spawn: beforeSubagentSpawn,
	resources_discover: resourcesDiscover,
	assistant_message: assistantMessage,
};

// ── Everything else ──────────────────────────────────────────────────────────

/** Folds a handler's answer into what earlier ones said; `done` ends the round. */
function fold(type, prior, answer) {
	if (type.startsWith("session_before_")) return { result: answer, done: Boolean(answer.cancel) };
	if (type === "cache_warming_decision") return { result: answer.action === undefined ? prior : { action: answer.action } };
	if (type === "session.compacting") {
		const context = prior?.context || answer.context ? [...(prior?.context ?? []), ...(answer.context ?? [])] : undefined;
		const preserveData = prior?.preserveData || answer.preserveData ? { ...prior?.preserveData, ...answer.preserveData } : undefined;
		const prompt = answer.prompt ?? prior?.prompt;
		return { result: { ...prior, ...answer, ...(context && { context }), ...(prompt !== undefined && { prompt }), ...(preserveData && { preserveData }) } };
	}
	if (type === "session_stop") {
		if (answer.decision === "block") return { result: answer, done: true };
		const more = answer.additionalContext || answer.reason;
		if (answer.continue !== true || !more) return { result: prior };
		return { result: prior ? { continue: true, additionalContext: `${prior.additionalContext || prior.reason}\n\n${more}` } : answer };
	}
	return { result: prior };
}

/** The last delivery to each extension: an event waits for the earlier ones of the same extension. */
const tails = new Map();

function reserve(type) {
	const turns = new Map();
	for (const extension of extensions) {
		if (!extension.handlers.get(type)?.length) continue;
		const before = tails.get(extension);
		const { promise, resolve } = Promise.withResolvers();
		tails.set(extension, promise);
		turns.set(extension, {
			before,
			release: () => {
				resolve();
				if (tails.get(extension) === promise) tails.delete(extension);
			},
		});
	}
	return turns;
}

async function plain(event, scope) {
	const turns = reserve(event.type);
	const deadline = performance.now() + limits.handler;
	let result;
	try {
		for (const [extension, turn] of turns) {
			if (turn.before) {
				let timer;
				const late = new Promise(resolve => (timer = setTimeout(resolve, Math.max(0, deadline - performance.now()), TIMED_OUT)));
				if ((await Promise.race([turn.before, late])) === TIMED_OUT) {
					logger.warn("Extension still handling an earlier event; delivering out of order", { extensionPath: extension.path, event: event.type, timeoutMs: limits.handler });
				}
				clearTimeout(timer);
			}
			for (const handler of extension.handlers.get(event.type) ?? []) {
				const answer = await runHandler(extension, handler, event, scope);
				if (!answer) continue;
				const folded = fold(event.type, result, answer);
				result = folded.result;
				if (folded.done) return result;
			}
			turn.release();
		}
	} finally {
		for (const turn of turns.values()) turn.release();
	}
	return result;
}

/** Shutdown handlers run side by side, each with a short limit. */
async function shutdown(event, list = extensions) {
	const runs = [];
	for (const extension of list) {
		for (const handler of extension.handlers.get(event.type) ?? []) runs.push(runHandler(extension, handler, event, { limit: limits.shutdown }));
	}
	await Promise.all(runs);
}

/** How the session started, once it has; extensions that come later are told. */
let start;

/** Tells extensions that joined a running session about its start. */
export async function startThem(list) {
	if (!start) return;
	for (const extension of list) for (const handler of extension.handlers.get(start.type) ?? []) await runHandler(extension, handler, start);
}

/** Lets extensions end, active or not. */
export const endThem = (list, reason) => shutdown({ type: "session_shutdown", reason }, list);

/** Delivers one event; the answer is what its handlers decided together. */
// The native batch announces every start up front. Extensions see a start
// after the final gate, even on veto. A preflight refusal skips that gate.
const starts = new Map();
async function releaseStart(id) {
	const pending = starts.get(id);
	if (!pending) return;
	starts.delete(id);
	await plain(pending.event, pending.scope);
}

export async function emit(event, scope = {}) {
	if (event.type === "tool_execution_start" && extensions.some(ext => ext.handlers.get("tool_call_final")?.length)) {
		starts.set(event.toolCallId, { event, scope });
		return;
	}
	if (event.type === "tool_execution_end" || event.type === "tool_execution_update") await releaseStart(event.toolCallId);
	if (event.type === "session_shutdown") starts.clear();
	approvalEvent(event, scope.signal);
	// An abort signal cannot travel, so events that have one get it here.
	if (scope.signal && (event.type === "session_stop" || event.type.startsWith("session_before_"))) event.signal = scope.signal;
	if (event.type === "session_start") start = event;
	if (event.type === "message_start" || event.type === "message_end") showReferences(event.message);
	if (event.type === "agent_end" || event.type === "session_stop") {
		for (const message of event.messages ?? []) {
			showReferences(message);
			classified(message);
		}
		classified(event.last_assistant_message);
	}
	const rule = event.type === "session_shutdown" ? ended => shutdown(ended) : (RULES[event.type] ?? plain);
	const result = await rule(event, scope);
	if (event.type === "tool_call_final") await releaseStart(event.toolCallId);
	flushRegistry();
	return result;
}
