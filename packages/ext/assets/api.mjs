// What an extension gets: `pi` (upstream's ExtensionAPI) and `ctx` (ExtensionContext, ExtensionCommandContext).
import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import * as path from "node:path";
import { createRunning } from "./running.mjs";
import { createSessionManager } from "./session.mjs";
import * as arktype from "./arktype.mjs";
import * as sdk from "./sdk.mjs";
import * as typebox from "./typebox.mjs";
import { ask, askNow, tell } from "./wire.mjs";
import * as zod from "./zod.mjs";

/** What omp told last: cwd, mode, hasUI, agent, model, thinking, tools, commands, … */
export const facts = { cwd: process.cwd(), mode: "print", hasUI: false, agent: { kind: "main", id: "Main", name: "main", depth: 0 } };
export const extensions = [];
export const flagValues = new Map();
export const customTools = [];
export const codeCommands = [];

let live = false;
export const goLive = () => (live = true);
const needLive = () => {
	if (!live) throw new Error("Extension runtime not initialized. Action methods cannot be called during extension loading.");
};
export const unported = what => new Error(`not ported yet: ${what}`);

// ── Errors, buses and timers ─────────────────────────────────────────────────

export const textOf = error => (error instanceof Error ? error.message : String(error));
export function reportError(extension, event, error) {
	tell("error", { extension, event, error: textOf(error), stack: error instanceof Error ? error.stack : undefined });
}

const listeners = new Map();
const presence = new Map();
const announce = (channel, here) => {
	for (const watch of presence.get(channel) ?? []) {
		try {
			watch(here);
		} catch (error) {
			sdk.logger.error("Event listener presence watcher error", { channel, error: String(error) });
		}
	}
};

/** The bus all extensions share, seen by one of them; `dispose` takes back what that one subscribed. */
function eventBus() {
	const mine = new Set();
	let disposed = false;
	const keep = (map, channel, entry, left) => {
		if (disposed) return () => {};
		const set = map.get(channel) ?? new Set();
		map.set(channel, set.add(entry));
		const undo = () => {
			mine.delete(undo);
			if (set.delete(entry) && set.size === 0) left?.();
		};
		mine.add(undo);
		return undo;
	};
	const clear = () => [...mine].forEach(undo => undo());
	return {
		emit: (channel, data) => {
			for (const handler of [...(listeners.get(channel) ?? [])]) handler(data);
		},
		on: (channel, handler) => {
			const safe = async data => {
				try {
					await handler(data);
				} catch (error) {
					sdk.logger.error("Event handler error", { channel, error: String(error) });
				}
			};
			const undo = keep(listeners, channel, safe, () => announce(channel, false));
			if (listeners.get(channel)?.size === 1) announce(channel, true);
			return undo;
		},
		hasListeners: channel => (listeners.get(channel)?.size ?? 0) > 0,
		watchListeners: (channel, watch) => keep(presence, channel, watch),
		clear,
		dispose: () => {
			disposed = true;
			clear();
		},
	};
}

const timers = new Set();
function runTimer(kind, callback, args) {
	const report = error => {
		sdk.logger.warn("Extension timer callback threw", { event: `${kind}_callback`, error: textOf(error) });
		reportError("<timer>", `${kind}_callback`, error);
	};
	try {
		const result = callback(...args);
		if (result instanceof Promise) result.catch(report);
	} catch (error) {
		report(error);
	}
}
const managed = {
	setInterval(callback, ms, ...args) {
		const timer = setInterval(() => runTimer("interval", callback, args), ms);
		timers.add(timer);
		return timer;
	},
	setTimeout(callback, ms, ...args) {
		const timer = setTimeout(() => {
			timers.delete(timer);
			runTimer("timeout", callback, args);
		}, ms);
		timers.add(timer);
		return timer;
	},
	clearTimer(timer) {
		if (timers.delete(timer)) clearTimeout(timer);
	},
};
export function clearTimers() {
	for (const timer of timers) clearTimeout(timer);
	timers.clear();
}

// ── Processes ────────────────────────────────────────────────────────────────

/** `pi.exec`: a program without a shell. A stop or timeout ends this child only. */
export function exec(command, args, options = {}) {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args ?? [], { cwd: options.cwd ?? facts.cwd, stdio: ["ignore", "pipe", "pipe"] });
		const out = { stdout: [], stderr: [] };
		for (const name of ["stdout", "stderr"]) child[name].on("data", part => out[name].push(part));
		let killed = false;
		const stop = () => {
			if (child.exitCode !== null || child.signalCode !== null) return;
			killed = true;
			child.kill("SIGTERM");
			setTimeout(() => child.kill("SIGKILL"), 1000).unref();
		};
		const timer = options.timeout > 0 ? setTimeout(stop, options.timeout) : undefined;
		if (options.signal?.aborted) stop();
		else options.signal?.addEventListener("abort", stop, { once: true });
		const settle = () => {
			clearTimeout(timer);
			options.signal?.removeEventListener("abort", stop);
		};
		child.on("error", error => {
			settle();
			reject(error);
		});
		child.on("close", code => {
			settle();
			const text = name => Buffer.concat(out[name]).toString("utf8");
			resolve({ stdout: text("stdout"), stderr: text("stderr"), code: killed ? -1 : (code ?? -1), killed });
		});
	});
}

// ── ctx.ui ───────────────────────────────────────────────────────────────────

const plainTheme = new Proxy(
	{ name: "dark", fg: (_color, text) => String(text), bg: (_color, text) => String(text) },
	{ get: (target, key) => target[key] ?? (typeof key === "string" ? text => String(text ?? "") : undefined) },
);
/** `draw.mjs`, once something draws: it brings a whole user interface library along. */
let drawing;
export const loadDrawing = async () => (drawing ??= await import("./draw.mjs"));
export const drawn = () => drawing;
export const themeNow = () => drawing?.themeNow() ?? plainTheme;

const labelOf = option => (typeof option === "string" ? option : option.label);

const show = (slot, key, content, options) => {
	if (facts.hasUI) void loadDrawing().then(draw => draw.place(slot, key, content, options));
};

/** Calls `run` with what closes a dialog, while `budget` stands still because a person decides. Nobody there gives `fallback`. */
async function decided(own, budget, options, fallback, run) {
	if (!facts.hasUI) return fallback;
	const signals = [own, options?.signal].filter(Boolean);
	const abort = signals.length > 1 ? AbortSignal.any(signals) : signals[0];
	if (abort?.aborted) return fallback;
	budget?.pause();
	try {
		return await run(abort);
	} finally {
		budget?.resume();
	}
}

/** `signal` closes an open dialog, `budget` stands still while a person decides. */
export const createUi = (signal, budget) => (facts.mode === "rpc" ? createClientUi(signal, budget) : createScreenUi(signal, budget));

function createScreenUi(signal, budget) {
	const dialog = (what, args, options, fallback) =>
		decided(signal, budget, options, fallback, async abort => {
			const { signal: _own, ...rest } = options ?? {};
			return (await ask(`ui.${what}`, { ...args, options: rest }, abort)) ?? fallback;
		});
	return {
		select: async (title, options, more) => {
			const index = await dialog("select", { title, choices: options.map(o => (typeof o === "string" ? { label: o } : { label: o.label, detail: o.description })) }, more);
			return index === undefined ? undefined : labelOf(options[index]);
		},
		confirm: (title, message, more) => dialog("confirm", { title, message }, more, false),
		input: (title, placeholder, more) => dialog("input", { title, placeholder }, more),
		editor: (title, prefill, more, editor) => dialog("editor", { title, prefill, editor }, more),
		...(facts.hasUI ? { formDialog: (html, more) => dialog("form", { html }, more) } : {}),
		custom: async (factory, options) => {
			if (facts.mode !== "tui") return undefined;
			const draw = await loadDrawing();
			budget?.pause();
			try {
				return await draw.custom(factory, { ...options, signal: options?.signal ?? signal });
			} finally {
				budget?.resume();
			}
		},
		notify: (message, type = "info") => tell("notify", { message: String(message), type }),
		setStatus: (key, text) => tell("ui", { slot: "status", key, text: text ?? null }),
		setWorkingMessage: message => tell("ui", { slot: "working", text: message ?? null }),
		setWidget: (key, content, options) => show("widget", key, content, options),
		setHeader: content => show("header", "", content),
		setFooter: content => show("footer", "", content),
		setTitle: title => tell("ui", { slot: "title", text: title }),
		setEditorText: text => tell("ui", { slot: "editor", text }),
		pasteToEditor: text => tell("ui", { slot: "paste", text }),
		getEditorText: () => (facts.hasUI ? (askNow("editorText") ?? "") : ""),
		onTerminalInput: () => () => {},
		rerenderMessage: () => {},
		refreshTranscript: () => tell("ui", { slot: "refresh" }),
		getLinkClicksAvailable: () => false,
		addAutocompleteProvider: () => {},
		get theme() {
			return themeNow();
		},
		getAllThemes: async () => (facts.hasUI ? ((await ask("themes")) ?? []) : []),
		getTheme: async name => (await loadDrawing()).namedTheme(name),
		setTheme: async theme => (facts.hasUI ? ask("setTheme", { theme: typeof theme === "string" ? theme : theme?.name }) : { success: false, error: "UI not available" }),
		getToolsExpanded: () => facts.toolsExpanded ?? false,
		setToolsExpanded: expanded => tell("ui", { slot: "expanded", on: expanded }),
	};
}

// ── ctx.ui of a client over RPC ──────────────────────────────────────────────

let marks = 0;
const emitsTitles = () => ["1", "true", "yes", "on"].includes((process.env.PI_RPC_EMIT_TITLE ?? "").trim().toLowerCase());

/** The answers to an `ask` dialog, checked against its questions; anything else throws. */
function askAnswers(frame, questions) {
	const { answers } = frame;
	if (!Array.isArray(answers) || answers.length !== questions.length) throw new Error(`Ask dialog response must carry ${questions.length} answers in question order`);
	const results = questions.map((question, index) => {
		const answer = answers[index];
		if (typeof answer !== "object" || answer === null || Array.isArray(answer) || answer.id !== question.id) throw new Error(`Ask dialog answer ${index} must have id ${JSON.stringify(question.id)}`);
		const name = `Ask dialog answer ${JSON.stringify(question.id)}`;
		const options = question.options.map(labelOf);
		const multi = question.multi ?? false;
		if (!Array.isArray(answer.selectedOptions)) throw new Error(`${name} must carry a selectedOptions array`);
		const selectedOptions = [];
		for (const label of answer.selectedOptions) {
			if (typeof label !== "string" || !options.includes(label)) throw new Error(`${name} selected unknown option ${JSON.stringify(label)}`);
			if (selectedOptions.includes(label)) throw new Error(`${name} selected ${JSON.stringify(label)} twice`);
			selectedOptions.push(label);
		}
		if (answer.customInput !== undefined && typeof answer.customInput !== "string") throw new Error(`${name} customInput must be a string`);
		const customInput = answer.customInput?.trim() || undefined;
		if (!multi && selectedOptions.length + (customInput === undefined ? 0 : 1) > 1) throw new Error(`${name} is single-select but carries more than one answer`);
		return { id: question.id, question: question.question, options, multi, selectedOptions, customInput };
	});
	return { kind: "submit", results };
}

/** Nobody answered in time: every question gets its recommended option, else the first. */
const recommended = questions => ({
	kind: "submit",
	results: questions.map(({ id, question, options, multi, recommended: index }) => {
		const labels = options.map(labelOf);
		const label = labels[Math.min(Math.max(index ?? 0, 0), Math.max(labels.length - 1, 0))];
		return { id, question, options: labels, multi: multi ?? false, selectedOptions: label === undefined ? [] : [label], customInput: undefined, timedOut: true };
	}),
});

function createClientUi(signal, budget) {
	const say = (slot, fields) => {
		if (facts.hasUI) tell("ui", { slot, ...fields });
	};
	/** `read` takes the client's answer, `late` stands for one that did not come in time. */
	const request = (fields, options, fallback, read, late = () => fallback) =>
		decided(signal, budget, options, fallback, async abort => {
			const mark = `d${++marks}`;
			const close = () => say("close", { mark });
			abort?.addEventListener("abort", close, { once: true });
			try {
				const end = await ask("client.dialog", { mark, timeout: options?.timeout, request: fields });
				if (end.late) {
					options?.onTimeout?.();
					return late(end);
				}
				if (end.data) return read(end);
				return !end.frame || end.frame.cancelled ? fallback : read(end.frame);
			} finally {
				abort?.removeEventListener("abort", close);
			}
		});
	const value = frame => frame.value;
	return {
		select: (title, options, more) => {
			const details = options.map(option => {
				const description = typeof option === "string" ? undefined : option.description?.trim();
				return description ? { description } : {};
			});
			const { initialIndex, selectionMarker, checkedIndices, markableCount, approval, toolCallId, parentToolCallId, timeout } = more ?? {};
			const marked = { initialIndex, selectionMarker, checkedIndices, markableCount, approval: approval ? true : undefined, toolCallId, parentToolCallId, timeout };
			return request({ method: "select", title, options: options.map(labelOf), optionDetails: details.some(d => d.description) ? details : undefined, ...marked }, more, undefined, value);
		},
		confirm: (title, message, more) => request({ method: "confirm", title, message, timeout: more?.timeout }, more, false, frame => ("confirmed" in frame ? frame.confirmed : false)),
		input: (title, placeholder, more) => request({ method: "input", title, placeholder, timeout: more?.timeout, secret: more?.secret }, more, undefined, value),
		// An editor has no time limit.
		editor: (title, prefill, more, editor) => request({ method: "editor", title, prefill, promptStyle: editor?.promptStyle }, { signal: more?.signal }, undefined, value),
		...(facts.hasUI
			? {
					formDialog: (html, more) => request({ method: "form", html }, more, undefined, ({ data }) => ({ data }), ({ data }) => ({ data, timedOut: true })),
					/** There only after the client's `set_ask_dialog`. */
					get askDialog() {
						if (!askNow("client.asksTogether")) return undefined;
						return (questions, more) => request({ method: "ask", questions, timeout: more?.timeout }, more, undefined, frame => askAnswers(frame, questions), () => recommended(questions));
					},
				}
			: {}),
		custom: async () => undefined,
		notify: (message, type) => say("notify", { text: String(message), type }),
		setStatus: (key, text) => say("status", { key, text }),
		setWorkingMessage: () => {},
		setWidget: (key, content, options) => {
			if (content === undefined || Array.isArray(content)) say("widget", { key, rows: content, options });
		},
		setHeader: () => {},
		setFooter: () => {},
		setTitle: title => {
			if (emitsTitles()) say("title", { text: title });
		},
		setEditorText: text => say("editor", { text }),
		pasteToEditor: text => say("editor", { text }),
		getEditorText: () => "",
		onTerminalInput: () => () => {},
		rerenderMessage: () => {},
		refreshTranscript: () => {},
		getLinkClicksAvailable: () => false,
		addAutocompleteProvider: () => {},
		get theme() {
			return themeNow();
		},
		getAllThemes: async () => [],
		getTheme: async () => undefined,
		setTheme: async () => ({ success: false, error: facts.hasUI ? "Theme switching not supported in RPC mode" : "UI not available" }),
		getToolsExpanded: () => false,
		setToolsExpanded: () => {},
	};
}

// ── ctx ──────────────────────────────────────────────────────────────────────

const compact = (instructions = {}) => {
	const { onComplete, onError, signal, ...options } = typeof instructions === "string" ? { instructions } : instructions;
	return ask("compact", options, signal).then(
		result => onComplete?.(result),
		error => {
			if (!onError) throw error;
			onError(error);
		},
	);
};

const models = {
	list: () => askNow("models") ?? [],
	current: () => facts.model,
	resolve: spec => askNow("model", { spec }),
	family: model => model.identity?.class && model.identity.class !== "unknown" ? model.identity.class : model.provider.toLowerCase(),
};

function sideReply(text, maxBytes = 4096) {
	const lines = text.split("\n");
	const out = [];
	for (let i = 0; i < lines.length;) {
		let end = i + 1;
		while (lines[end] === lines[i]) end++;
		if (end - i > 3) out.push(lines[i], `[…${end - i}×]`);
		else out.push(...lines.slice(i, end));
		i = end;
	}
	const result = out.join("\n");
	const bytes = Buffer.from(result);
	if (bytes.length <= maxBytes) return result;
	const suffix = "\n[…truncated]";
	let end = Math.max(0, maxBytes - Buffer.byteLength(suffix));
	while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--;
	return bytes.toString("utf8", 0, end) + suffix;
}

/** `scope` carries what belongs to one handler or call: its signal, its budget, the agent it serves. */
export function createContext({ signal, budget, agent, context, nativeTool } = {}) {
	const own = {
		ui: createUi(signal, budget),
		mode: facts.mode,
		hasUI: facts.hasUI,
		cwd: facts.cwd,
		agent: agent ?? facts.agent,
		signal,
		sessionManager: createSessionManager(facts),
		models,
		modelRegistry: {
			getAll: models.list,
			getAvailable: models.list,
			find: (provider, id) => models.resolve(`${provider}/${id}`),
			getApiKey: model => ask("apiKey", { model: `${model.provider}/${model.id}` }),
		},
		get model() {
			return facts.model;
		},
		isProjectTrusted: () => facts.trusted ?? true,
		isIdle: () => facts.idle ?? true,
		hasPendingMessages: () => facts.pendingMessages ?? false,
		abort: () => tell("act", { what: "abort" }),
		shutdown: () => tell("act", { what: "shutdown" }),
		compact,
		getSystemPrompt: () => facts.systemPrompt ?? [],
		getContextUsage: () => {
			if (facts.liveContext) {
				try { return askNow("contextUsage"); } catch { /* The session may be closing. */ }
			}
			return facts.contextUsage;
		},
		getContextBreakdown: async () => ask("contextBreakdown"),
		getApprovalMode: () => facts.approvalMode,
		getAsyncJobSnapshot: () => askNow("jobs") ?? null,
		cancelAsyncJob: id => askNow("cancelJob", { id }) ?? false,
		get skills() {
			return facts.skills ?? [];
		},
		hideSkill: async name => void (await ask("hideSkill", { name, hidden: true })),
		unhideSkill: async name => void (await ask("hideSkill", { name, hidden: false })),
		runEphemeralTurn: async ({ signal: own, onTextDelta, ...request }) => {
			for (const key of ["maxTokens", "maxContextBytes"]) {
				const n = request[key];
				if (n !== undefined && (!Number.isSafeInteger(n) || n <= 0)) throw new Error(`${key} must be a positive safe integer.`);
			}
			const stop = own && signal ? AbortSignal.any([own, signal]) : own ?? signal;
			stop?.throwIfAborted();
			const result = await ask("ephemeralTurn", { purpose: "extension", ...request }, stop);
			if (result.replyText) await onTextDelta?.(result.replyText);
			const text = result.replyText.trim();
			result.replyText = request.dedupeReply === false ? text : sideReply(text, request.replyMaxBytes);
			return result;
		},
		...managed,
		...(context ? { addAdditionalContext: text => context.push(text) } : {}),
		// An extension's tool that took the name of a built-in one may still run that.
		...(nativeTool ? { invokeTool: (params, options) => ask("invokeTool", { name: nativeTool, params }, options?.signal ?? signal) } : {}),
	};
	return Object.defineProperties(own, Object.getOwnPropertyDescriptors(createRunning(facts, own.agent)));
}

/** What only a command's handler may do. */
export const createCommandContext = signal =>
	Object.assign(createContext({ signal }), {
		waitForIdle: () => ask("waitForIdle"),
		newSession: ({ parentSession } = {}) => ask("newSession", { parentSession }),
		switchSession: sessionPath => ask("switchSession", { path: sessionPath }),
		branch: entryId => ask("branch", { entryId }),
		navigateTree: (targetId, options) => ask("navigateTree", { targetId, ...options }),
		reload: () => ask("reload"),
	});

// ── pi ───────────────────────────────────────────────────────────────────────

let dirty = false;
const changed = () => {
	if (!live || dirty) return;
	dirty = true;
	queueMicrotask(flushRegistry);
};
let describe = () => ({});
export const describeWith = make => (describe = make);
/** Tells omp what is registered, when that changed since the last time. */
export function flushRegistry() {
	if (!dirty) return;
	dirty = false;
	tell("registry", { registry: describe() });
}

const SCHEME = /^[a-z][a-z0-9+.-]+$/;
const TAKEN = ["about", "blob", "data", "file", "ftp", "http", "https", "javascript", "mailto", "ssh", "ws", "wss"];
const OWN = ["agent", "attachment", "cfg", "conflict", "git", "help", "history", "issue", "local", "mcp", "memory", "mr", "omp", "pr", "proc", "rule", "security", "session", "skill", "ssh", "vault"];
const SHAPES = ["box", "band", "claude", "pi", "borderless", "rule", "field", "rail"];
const TIERS = {
	openai: ["auto", "default", "flex", "scale", "priority", "ultrafast"],
	anthropic: ["priority"],
	google: ["flex", "priority"],
	devin: ["priority"],
};

export function createExtension(given, resolved) {
	const maps = ["handlers", "tools", "commands", "flags", "shortcuts", "messageRenderers", "todoBackends", "providers", "composerShapes"];
	const lists = ["linkSchemes", "thinkingRenderers", "textRenderers", "presenters", "writeFallbacks", "deleteFallbacks"];
	return { path: given, resolvedPath: resolved, ...Object.fromEntries(lists.map(name => [name, []])), ...Object.fromEntries(maps.map(name => [name, new Map()])) };
}

/** Functions only, no `this`: extensions take `pi.on` and its siblings off the object. */
export function createApi(extension) {
	const put = (map, key, value) => {
		map.set(key, value);
		changed();
	};
	const events = eventBus();
	extension.disposeEvents = events.dispose;
	return {
		supportsFinalToolCall: true,
		logger: sdk.logger,
		typebox,
		arktype: arktype.type,
		zod,
		pi: sdk,
		events,
		on: (event, handler) => put(extension.handlers, event, [...(extension.handlers.get(event) ?? []), handler]),
		registerTool: tool => put(extension.tools, tool.name, tool),
		registerCommand: (name, options) => put(extension.commands, name, { name, ...options }),
		registerShortcut: (shortcut, options) => put(extension.shortcuts, shortcut, options),
		getShortcutConflict: shortcut => askNow("shortcutConflict", { shortcut, extension: extension.path }),
		registerFlag: (name, options) => {
			if (options.default !== undefined && !flagValues.has(name)) flagValues.set(name, options.default);
			put(extension.flags, name, options);
		},
		getFlag: name => (extension.flags.has(name) ? flagValues.get(name) : undefined),
		setLabel: label => {
			extension.label = label;
			changed();
		},
		registerMessageRenderer: (type, renderer) => put(extension.messageRenderers, type, renderer),
		registerAssistantThinkingRenderer: renderer => {
			extension.thinkingRenderers.push(renderer);
			changed();
		},
		registerAssistantTextRenderer: renderer => {
			extension.textRenderers.push(renderer);
			changed();
		},
		registerTranscriptPresenter: presenter => {
			if (typeof presenter !== "function") throw new TypeError(`registerTranscriptPresenter expects a function, got ${typeof presenter} (extension ${extension.resolvedPath})`);
			extension.presenters.push(presenter);
			changed();
			let registered = true;
			return () => {
				if (!registered) return;
				registered = false;
				extension.presenters.splice(extension.presenters.indexOf(presenter), 1);
				changed();
			};
		},
		registerComposerShape: shape => {
			const { id, label } = shape;
			if (typeof id !== "string" || id.length === 0 || id !== id.trim()) throw new TypeError("Composer shape id must be a non-empty trimmed string");
			if (typeof label !== "string" || label.trim().length === 0) throw new TypeError(`Composer shape "${id}" must have a label`);
			if (typeof shape.row !== "function" || typeof shape.sideWidth !== "function") {
				throw new TypeError(`Composer shape "${id}" must implement row() and sideWidth() (see the ComposerShape contract in docs/extensions.md)`);
			}
			if (SHAPES.includes(id)) throw new Error(`Cannot replace built-in composer shape "${id}"`);
			put(extension.composerShapes, id, shape);
		},
		registerFileWriteFallback: handler => void extension.writeFallbacks.push(handler),
		registerFileDeleteFallback: handler => void extension.deleteFallbacks.push(handler),
		registerLinkScheme: scheme => {
			const name = scheme.toLowerCase();
			if (!SCHEME.test(name)) throw new Error(`registerLinkScheme: "${scheme}" is not a URL scheme of two or more characters (letters, digits, "+", "-", ".")`);
			if (TAKEN.includes(name) || OWN.includes(name)) throw new Error(`registerLinkScheme: "${scheme}" is reserved for standard or omp-internal links`);
			if (!extension.linkSchemes.includes(name)) extension.linkSchemes.push(name);
			changed();
		},
		registerTodoBackend: backend => {
			const { id } = backend;
			if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) {
				throw new TypeError('Todo backend id must be letters, digits, ".", "_" or "-", starting with a letter or digit');
			}
			if (id === "native") throw new Error(`Todo backend id "${id}" is reserved for omp's own todo list`);
			if (typeof backend.replace !== "function") throw new TypeError(`Todo backend "${id}" must have a replace function`);
			if (backend.apply !== undefined && typeof backend.apply !== "function") throw new TypeError(`Todo backend "${id}" apply must be a function`);
			put(extension.todoBackends, id, backend);
		},
		registerProvider: (name, config) => put(extension.providers, name, config),
		unregisterProvider: name => {
			for (const other of extensions) other.providers.delete(name);
			extension.providers.delete(name);
			changed();
		},
		supportsCatalogRule: name => askNow("catalogRule", { name }) ?? false,
		sendMessage: (message, options = {}) => {
			needLive();
			tell("act", { what: "sendMessage", message, options });
		},
		sendUserMessage: async (content, options = {}) => {
			needLive();
			tell("act", { what: "sendUserMessage", content, options });
		},
		appendEntry: (customType, data) => {
			needLive();
			tell("act", { what: "appendEntry", customType, data });
		},
		exec: (command, args, options) => exec(command, args, options),
		getActiveTools: () => (needLive(), [...((facts.liveContext ? askNow("activeTools") : facts.activeTools) ?? [])]),
		getAllTools: () => (needLive(), askNow("tools") ?? []),
		setActiveTools: async names => {
			needLive();
			facts.activeTools = [...names];
			await ask("setActiveTools", { names });
		},
		getCommands: () => (needLive(), askNow("commands") ?? []),
		setModel: async model => (needLive(), (await ask("setModel", { model: `${model.provider}/${model.id}` })) === true),
		getThinkingLevel: () => (needLive(), facts.thinkingLevel),
		setThinkingLevel: (level, persist) => {
			needLive();
			facts.thinkingLevel = level;
			tell("act", { what: "setThinkingLevel", level, persist });
		},
		getServiceTiers: () => (needLive(), { ...(facts.liveContext ? askNow("serviceTiers") : facts.serviceTiers) }),
		setServiceTier: (family, tier) => {
			if (!Object.hasOwn(TIERS, family) || (tier !== undefined && !TIERS[family].includes(tier))) {
				throw new TypeError(`Invalid service tier "${String(tier)}" for family "${String(family)}"`);
			}
			needLive();
			askNow("setServiceTier", { family, tier });
		},
		getSessionName: () => (needLive(), createSessionManager(facts).getSessionName()),
		setSessionName: async name => {
			needLive();
			await ask("setSessionName", { name });
		},
	};
}

// The callbacks stay with their module, only a handle crosses the host boundary.
const staging = new AsyncLocalStorage();
const proposals = new Map();
let serial = 0;

export async function runStaged(session, execute) {
	const slot = {};
	const result = await staging.run(slot, execute);
	if (!slot.action) return { result };
	const id = `custom:${++serial}`;
	const source = slot.action.sourceToolName ?? "custom_tool";
	proposals.set(session, { id, source, action: slot.action });
	return { result, pending: { id, source } };
}

export async function settleStaged({ session, pendingId, name, params }) {
	const staged = proposals.get(session);
	if (!staged || staged.id !== pendingId) throw new Error("No pending action remains.");
	proposals.delete(session);
	const reason = params.reason.trim();
	const action = name === "resolve" ? "apply" : "discard";
	const { label } = staged.action;
	const details = { action, reason, sourceToolName: staged.source, label };
	let result;
	try {
		result = action === "apply" ? await staged.action.apply(reason) : await staged.action.reject?.(reason);
	} catch (error) {
		if (action !== "apply") throw error;
		if (!proposals.has(session)) proposals.set(session, staged);
		return { retry: true, result: { isError: true, content: [{ type: "text", text: `Apply failed: ${textOf(error)}` }] } };
	}
	if (result == null) return { result: { content: [{ type: "text", text: `Discarded: ${label}. Reason: ${reason}` }], details } };
	if (result.details != null) details.sourceResultDetails = result.details;
	return { result: { ...result, details } };
}

/** The `pi` of custom tools and of commands in code. */
export const createToolApi = () => ({
	cwd: facts.cwd,
	exec,
	ui: createUi(),
	hasUI: facts.hasUI,
	logger: sdk.logger,
	typebox,
	arktype: arktype.type,
	zod,
	pi: sdk,
	pushPendingAction: action => {
		const slot = staging.getStore();
		if (!slot) throw new Error("Pending action store unavailable for custom tools in this runtime.");
		slot.action = action;
	},
});

export const resolveFile = (file, cwd) => path.resolve(cwd, file.startsWith("~/") ? path.join(process.env.HOME ?? "", file.slice(2)) : file);
