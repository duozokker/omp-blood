// omp's host for extensions, custom tools and commands written in JavaScript or TypeScript. omp starts it with the user's bun or node.
// Requests `{id, do, …}` are answered with `{id, value}` or `{id, error}`; see `packages/ext/host.blood` for the other side.
import * as api from "./api.mjs";
import { OmpErrors } from "./arktype.mjs";
import { emit, limits } from "./dispatch.mjs";
import { hookImports, importModule } from "./resolve.mjs";
import { stopJob } from "./running.mjs";
import { logger } from "./sdk.mjs";
import { todoApply, todoList } from "./todo.mjs";
import { captureConsole, exitThroughOmp, listen, send, tell } from "./wire.mjs";

const { codeCommands, customTools, extensions, facts, flagValues, textOf } = api;
const running = new Map();

// ── What is registered, for omp ──────────────────────────────────────────────

/** The JSON Schema of whatever builder made `parameters`. */
function jsonSchema(parameters) {
	const make = parameters?.toJsonSchema ?? parameters?.toJSONSchema;
	if (typeof make === "function") return make.call(parameters);
	if (typeof parameters === "function") throw new Error("parameters have no JSON Schema");
	return parameters ?? { type: "object", properties: {} };
}

function describeTool(tool, origin) {
	let parameters = { type: "object", properties: {} };
	try {
		parameters = jsonSchema(tool.parameters);
	} catch (error) {
		api.reportError(origin, "registerTool", error);
	}
	const approval = typeof tool.approval === "function" ? "ask" : tool.approval;
	return {
		name: tool.name,
		label: tool.label,
		description: tool.description,
		parameters,
		strict: tool.strict,
		hidden: tool.hidden,
		defaultInactive: tool.defaultInactive,
		loadMode: tool.loadMode,
		approval,
		approvalDetails: typeof tool.formatApprovalDetails === "function",
		renderCall: typeof tool.renderCall === "function",
		renderResult: typeof tool.renderResult === "function",
		path: origin,
	};
}

function describe() {
	const of = (name, make) => extensions.flatMap(extension => [...extension[name]].map(([key, value]) => make(key, value, extension)));
	return {
		extensions: extensions.map(({ path, resolvedPath, label, linkSchemes }) => ({ path, resolvedPath, label, linkSchemes })),
		handlers: [...new Set(extensions.flatMap(extension => [...extension.handlers.keys()]))],
		tools: of("tools", (_name, tool, extension) => describeTool(tool, tool.sourcePath ?? extension.resolvedPath)),
		customTools: customTools.map(({ tool, path }) => describeTool(tool, path)),
		commands: of("commands", (name, command, extension) => ({
			name,
			description: command.description,
			completes: typeof command.getArgumentCompletions === "function",
			path: extension.path,
		})),
		codeCommands: codeCommands.map(({ command, path, source }) => ({ name: command.name, description: command.description, completes: typeof command.getArgumentCompletions === "function", path, source })),
		shortcuts: of("shortcuts", (key, { description }, extension) => ({ key, description, path: extension.path })),
		flags: of("flags", (name, { description, type, default: fallback }, extension) => ({ name, description, type, default: fallback, path: extension.path })),
		messageRenderers: of("messageRenderers", name => name),
		drawsThinking: extensions.some(extension => extension.thinkingRenderers.length > 0),
		presents: extensions.some(extension => extension.presenters.length > 0),
		linkSchemes: [...new Set(extensions.flatMap(extension => extension.linkSchemes))],
		composerShapes: of("composerShapes", (id, shape) => ({
			id,
			label: shape.label,
			...Object.fromEntries(["description", "statusAttachment", "bottomBar", "bottomBarGap", "filled", "sideBorders", "gutter", "paddingX"].map(key => [key, shape[key]])),
		})),
		fallsBack: { write: extensions.some(extension => extension.writeFallbacks.length > 0), delete: extensions.some(extension => extension.deleteFallbacks.length > 0) },
		drawsText: extensions.some(extension => extension.textRenderers.length > 0),
		todoBackends: of("todoBackends", (id, { label, description, apply }) => ({ id, label, description, apply: apply !== undefined })),
		providers: of("providers", (name, config, extension) => ({
			name,
			path: extension.path,
			config: JSON.parse(JSON.stringify(config)),
			functions: Object.keys(config).filter(key => typeof config[key] === "function"),
		})),
	};
}

// ── Loading ──────────────────────────────────────────────────────────────────

const errors = [];
/** Names of omp's own tools, which an extension's tool may take over. */
let natives = new Set();
const fail = (kind, path, error) => errors.push({ kind, path, error });

async function loadExtension(path, fresh) {
	const file = api.resolveFile(path, facts.cwd);
	const extension = api.createExtension(path, file);
	try {
		const module = await importModule(file, fresh);
		const nested = typeof module.default === "object" ? module.default?.default : undefined;
		const factory = [module.default, nested].find(candidate => typeof candidate === "function");
		if (!factory) return fail("extension", path, `Extension does not export a valid factory function: ${path}`);
		await factory(api.createApi(extension));
		extensions.push(extension);
	} catch (error) {
		extension.disposeEvents?.();
		fail("extension", path, `Failed to load extension: ${textOf(error)}`);
	}
}

const isTool = tool =>
	typeof tool === "object" &&
	tool !== null &&
	typeof tool.name === "string" &&
	tool.name.length > 0 &&
	typeof tool.description === "string" &&
	"parameters" in tool &&
	typeof tool.execute === "function";

async function loadTool(path, taken, fresh) {
	const file = api.resolveFile(path, facts.cwd);
	if (/\.(md|json)$/.test(file)) return fail("tool", path, "Declarative tool files (.md, .json) cannot be loaded as executable modules");
	try {
		const module = await importModule(file, fresh);
		const given = module.default ?? module;
		const factory = typeof given === "function" ? given : given.default;
		if (typeof factory !== "function") return fail("tool", path, "Tool must export a default function");
		const made = await factory(api.createToolApi());
		for (const [index, tool] of (Array.isArray(made) ? made : [made]).entries()) {
			if (!isTool(tool)) {
				fail("tool", path, `Tool factory returned invalid tool at index ${index}: expected object with string name, string description, parameters, and execute function`);
			} else if (taken.has(tool.name)) {
				fail("tool", path, `Tool name "${tool.name}" conflicts with existing tool`);
			} else {
				taken.add(tool.name);
				customTools.push({ tool, path: file });
			}
		}
	} catch (error) {
		fail("tool", path, `Failed to load tool: ${textOf(error)}`);
	}
}

const commandFault = command => {
	if (!command?.name || typeof command.name !== "string") return "Command must have a name";
	if (!command.description) return `Command "${command.name}" must have a description`;
	if (typeof command.execute !== "function") return `Command "${command.name}" must have an execute function`;
	return undefined;
};

async function loadCommand({ path, source }, fresh) {
	try {
		const module = await importModule(path, fresh);
		const factory = module.default ?? module;
		if (typeof factory !== "function") return fail("command", path, "Command must export a default function");
		const made = await factory(api.createToolApi());
		const commands = Array.isArray(made) ? made : [made];
		const wrong = commands.map(commandFault).find(Boolean);
		if (wrong) return fail("command", path, wrong);
		for (const command of commands) {
			if (codeCommands.some(known => known.command.name === command.name)) fail("command", path, `Command name "${command.name}" conflicts with existing command`);
			else codeCommands.push({ command, path, source });
		}
	} catch (error) {
		fail("command", path, `Failed to load command: ${textOf(error)}`);
	}
}

async function load({ paths = [], tools = [], commands = [], builtins = [], flags = {}, limits: given, fresh }) {
	Object.assign(limits, given);
	for (const [name, value] of Object.entries(flags)) flagValues.set(name, value);
	errors.length = 0;
	// The theme of contexts is not asynchronous, so what draws is there before the first module.
	if (facts.hasUI) await api.loadDrawing();
	// Imports may run side by side; factories run one after another in load order.
	await Promise.allSettled(paths.map(path => importModule(api.resolveFile(path, facts.cwd), fresh)));
	for (const path of paths) await loadExtension(path, fresh);
	for (const command of commands) await loadCommand(command, fresh);
	natives = new Set(builtins);
	const taken = new Set(builtins);
	for (const path of tools) await loadTool(path, taken, fresh);
	return { errors: [...errors], registry: describe() };
}

// ── Calls ────────────────────────────────────────────────────────────────────

const last = (name, key) => extensions.findLast(extension => extension[name].has(key));

function findTool(name) {
	const owner = last("tools", name);
	if (owner) return { tool: owner.tools.get(name) };
	const custom = customTools.find(({ tool }) => tool.name === name);
	if (!custom) throw new Error(`Tool ${name} not found`);
	return { tool: custom.tool, isCustom: true };
}

/** The arguments as the schema's own parser hands them over, defaults and transformations applied. */
function parsed(parameters, params) {
	if (typeof parameters?.safeParse === "function") {
		const result = parameters.safeParse(params);
		return result.success ? result.data : params;
	}
	if (typeof parameters !== "function") return params;
	const result = parameters(structuredClone(params));
	return result instanceof OmpErrors ? params : result;
}

async function callTool({ name, callId, params }, { signal, id }) {
	const { tool, isCustom } = findTool(name);
	const context = [];
	const ctx = api.createContext({ signal, context, nativeTool: !isCustom && natives.has(name) ? name : undefined });
	const input = parsed(tool.parameters, params);
	const update = partial => tell("update", { id, partial });
	const result = isCustom ? await tool.execute(callId, input, update, ctx, signal) : await tool.execute(callId, input, signal, update, ctx);
	return { result: result ?? { content: [] }, context };
}

/** An approval that depends on the arguments, and the lines a prompt shows. */
async function approve({ name, params }) {
	const { tool } = findTool(name);
	const approval = typeof tool.approval === "function" ? await tool.approval(params) : tool.approval;
	const details = tool.formatApprovalDetails?.(params);
	return { approval, details: details === undefined ? [] : [details].flat().map(String) };
}

async function runCommand({ name, args }) {
	const owner = last("commands", name);
	if (!owner) throw new Error(`Unknown command: ${name}`);
	await owner.commands.get(name).handler(args, api.createCommandContext());
}

const findCodeCommand = name => codeCommands.find(({ command }) => command.name === name)?.command;

/** `words` are the arguments as omp splits them, `args` the text behind the name. A command that was stopped ends without an error. */
async function runCodeCommand({ name, words, args }, { signal }) {
	const command = findCodeCommand(name);
	if (!command) throw new Error(`Unknown command: ${name}`);
	const ctx = api.createCommandContext(signal);
	try {
		const text = await command.execute(words, { ...ctx, hasQueuedMessages: ctx.hasPendingMessages }, args);
		return typeof text === "string" ? { prompt: text } : {};
	} catch (error) {
		if (signal.aborted && (error === signal.reason || error?.name === "AbortError")) return {};
		throw error;
	}
}

async function complete({ name, prefix }) {
	const owner = last("commands", name)?.commands.get(name);
	const items = owner ? await owner.getArgumentCompletions?.(prefix) : await findCodeCommand(name)?.getArgumentCompletions?.(prefix, facts.cwd);
	return { items: items ?? [] };
}

async function pressShortcut({ key }) {
	const owner = last("shortcuts", key);
	await owner?.shortcuts.get(key).handler(api.createContext());
}

const rowsIn = (draw, output, width, origin) => {
	const rows = draw.rowsOnce(output, width, error => api.reportError("<ui>", origin, error));
	return rows === undefined ? {} : { rows };
};

/** Rows a tool draws for itself; nothing when it has no renderer of its own. */
async function render({ name, part, args, result, options, width }) {
	const draw = await api.loadDrawing();
	const { tool } = findTool(name);
	const theme = draw.themeNow();
	const more = new Proxy(theme, { get: (target, key) => (Object.hasOwn(options ?? {}, key) ? options[key] : target[key]) });
	return rowsIn(draw, part === "call" ? tool.renderCall?.(args, more, theme) : tool.renderResult?.(result, more, theme, args), width, name);
}

async function renderMessage({ message, expanded, width }) {
	const draw = await api.loadDrawing();
	const renderer = last("messageRenderers", message.customType)?.messageRenderers.get(message.customType);
	return rowsIn(draw, renderer?.(message, { expanded }, draw.themeNow()), width, message.customType);
}

/** What extensions draw under a thinking block, one below the other. */
async function renderThinking({ width, ...context }) {
	const draw = await api.loadDrawing();
	const rows = [];
	for (const extension of extensions) {
		for (const renderer of extension.thinkingRenderers) {
			try {
				rows.push(...(rowsIn(draw, renderer({ ...context, requestRender() {} }, draw.themeNow()), width, "thinking").rows ?? []));
			} catch (error) {
				api.reportError(extension.path, "assistant_thinking", error);
			}
		}
	}
	return { rows };
}

/** The markdown to show for a text block of an answer; each renderer gets what the one before it made. */
function renderText({ text, ...context }) {
	let now = text;
	for (const extension of extensions) {
		for (const renderer of extension.textRenderers) {
			try {
				const made = renderer({ ...structuredClone(context), text: now });
				if (typeof made === "string") now = made;
			} catch (error) {
				api.reportError(extension.path, "assistant_text", error);
			}
		}
	}
	return { text: now };
}

/** How a block of the transcript is drawn: `full`, `hidden`, `compact`, or rows for a compact one; nothing leaves it to omp. */
async function present({ block, width }) {
	const wrong = answer => new TypeError(`Transcript presenter answered ${answer instanceof Promise ? "a Promise" : JSON.stringify(answer)}`);
	for (const extension of extensions) {
		for (const presenter of extension.presenters) {
			try {
				const answer = presenter(block);
				if (answer === undefined) continue;
				if (["full", "hidden", "compact"].includes(answer)) return { how: answer };
				if (typeof answer?.compact !== "object" || answer.compact === null) throw wrong(answer);
				const draw = await api.loadDrawing();
				const { label, rows = [] } = answer.compact;
				return { how: "compact", label: label === undefined ? undefined : draw.textRow(label, width), rows: rows.map(row => draw.textRow(row, width)) };
			} catch (error) {
				api.reportError(extension.path, "transcript_presenter", error);
				return { how: "full" };
			}
		}
	}
	return {};
}

/** The chrome of an extension's composer shape around the rows omp wrote. `colors` are the escapes omp draws with. */
async function composerChrome({ shape: id, rows, width, paddingX, colors = {}, status, imeSafe }) {
	const shape = last("composerShapes", id)?.composerShapes.get(id);
	if (!shape) throw new Error(`Unknown composer shape "${id}"`);
	const draw = await api.loadDrawing();
	const paint = name => text => (colors[name] ? `${colors[name]}${text}\u001b[0m` : String(text));
	const chrome = { width, paddingX, theme: draw.themeNow(), border: paint("border"), accent: paint("accent"), surface: paint("surface"), box: draw.boxGlyphs(), status };
	const out = [];
	let textRow = 0;
	const top = shape.top?.(chrome);
	if (top !== undefined) out.push(top);
	rows.forEach(({ text, pad = "", overflow = 0 }, index) => {
		const first = index === 0;
		const isLast = index === rows.length - 1;
		const gutter = shape.gutter ? (first ? shape.gutter : " ".repeat(draw.widthOf(shape.gutter))) : "";
		const made = shape.row({ ...chrome, text, pad, gutter, first, last: isLast, overflow, imeSafeCursorTail: isLast && shape.sideBorders && imeSafe ? true : undefined });
		const lines = Array.isArray(made) ? made : made.rows;
		if (first) textRow = out.length + (Array.isArray(made) ? 0 : made.textRow);
		out.push(...lines);
	});
	const bottom = shape.bottom?.(chrome);
	if (bottom !== undefined) out.push(bottom);
	return { rows: out.map(String), textRow, sideWidth: shape.sideWidth(paddingX) };
}

/** A write or delete the system refused, offered to extensions with a way around; the first `true` counts. */
async function fileFallback({ kind, dst, content, cause, confirmedFile, sessionId }, { signal }) {
	const error = Object.assign(new Error(cause?.message ?? "permission denied"), { code: cause?.code });
	const request = kind === "write" ? { dst, content, cause: error, sessionId } : { dst, cause: error, confirmedFile, sessionId };
	for (const extension of extensions) {
		for (const handler of extension[`${kind}Fallbacks`]) {
			try {
				if (await handler(request, api.createContext({ signal }))) return { done: true };
			} catch (failure) {
				logger.warn(`Extension file ${kind} fallback handler threw; trying next handler`, { extension: extension.path, error: textOf(failure) });
			}
		}
	}
	return { done: false };
}

async function toolSession({ event }) {
	for (const { tool, path } of customTools) {
		try {
			await tool.onSession?.(event, api.createContext());
		} catch (error) {
			api.reportError(path, "onSession", error);
		}
	}
}

/** Takes everything back, so that `load` starts from nothing. */
function unload() {
	api.clearTimers();
	api.drawn()?.closeViews();
	for (const extension of extensions) extension.disposeEvents();
	extensions.length = customTools.length = codeCommands.length = 0;
}

const JOBS = {
	load,
	unload,
	approve,
	complete,
	render,
	todoList,
	todoApply,
	emit: ({ event, agent }, { signal }) => emit(event, { signal, agent }),
	tool: callTool,
	command: runCommand,
	codeCommand: runCodeCommand,
	shortcut: pressShortcut,
	message: renderMessage,
	thinking: renderThinking,
	text: renderText,
	viewInput: request => api.drawn()?.input(request),
	toolSession,
	present,
	composerChrome,
	fileFallback,
	stopJob,
	flags: ({ values }) => Object.entries(values).forEach(([name, value]) => flagValues.set(name, value)),
	live: () => void api.goLive(),
	ping: () => true,
};

async function serve(request) {
	if (request.facts) {
		Object.assign(facts, request.facts);
		api.drawn()?.factsChanged();
	}
	if (request.abort !== undefined) return running.get(request.abort)?.abort();
	const { id, do: job } = request;
	if (!job) return;
	const stop = new AbortController();
	if (id !== undefined) running.set(id, stop);
	try {
		if (!JOBS[job]) throw new Error(`Unknown request: ${job}`);
		const value = await JOBS[job](request, { signal: stop.signal, id });
		api.flushRegistry();
		if (id !== undefined) send({ id, value: value ?? null });
	} catch (error) {
		if (id !== undefined) send({ id, error: textOf(error), stack: error instanceof Error ? error.stack : undefined });
		else api.reportError("<host>", job, error);
	} finally {
		running.delete(id);
	}
}

// A mistake in a callback of an extension is reported and does not end the others.
process.on("uncaughtException", error => api.reportError("<extension>", "uncaughtException", error));
process.on("unhandledRejection", error => api.reportError("<extension>", "unhandledRejection", error));

captureConsole();
await hookImports();
api.describeWith(describe);
const end = exitThroughOmp();
listen(serve, () => end(0));
send({ tell: "ready" });
