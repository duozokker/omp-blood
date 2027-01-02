// omp's host for extensions, custom tools and commands written in JavaScript or TypeScript. omp starts it with the user's bun or node.
// Requests `{id, do, …}` are answered with `{id, value}` or `{id, error}`; see `packages/ext/host.blood` for the other side.
import * as api from "./api.mjs";
import { OmpErrors } from "./arktype.mjs";
import { emit } from "./dispatch.mjs";
import { arrange, isNative, load, reload, unload } from "./loading.mjs";
import { lent, runProvider, startSource, stopSource } from "./provider.mjs";
import { hookImports } from "./resolve.mjs";
import { agentLetter, stopJob } from "./running.mjs";
import { logger } from "./sdk.mjs";
import { todoApply, todoList } from "./todo.mjs";
import { ask, captureConsole, exitThroughOmp, listen, send, tell } from "./wire.mjs";

const { codeCommands, customTools, extensions, facts, flagValues, textOf } = api;
const running = new Map();

// ── What is registered, for omp ──────────────────────────────────────────────

/** Whether omp's own type library made `parameters` (`pi.arktype`, `pi.typebox`, `pi.zod`). */
const isOwnType = parameters => typeof parameters === "function" && typeof parameters.toJsonSchema === "function" && typeof parameters.assert === "function";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isAnything = schema => schema === true || (isRecord(schema) && Object.keys(schema).length === 0);

/** Every schema right below `node`; what stands in `default`, `enum` and the like is data. */
function* partsOf(node) {
	for (const key of ["additionalProperties", "unevaluatedProperties", "unevaluatedItems", "items", "contains", "propertyNames", "if", "then", "else", "not"]) if (Object.hasOwn(node, key)) yield* [node[key]].flat();
	for (const key of ["properties", "patternProperties", "$defs", "definitions"]) if (isRecord(node[key])) yield* Object.values(node[key]);
	for (const key of ["anyOf", "oneOf", "allOf", "prefixItems"]) if (Array.isArray(node[key])) yield* node[key];
}

/** Takes the branch out of a union that `undefined` left behind: it would let any value pass. */
function withoutUndefined(node) {
	if (!isRecord(node)) return;
	for (const key of ["anyOf", "oneOf"]) {
		if (!Array.isArray(node[key])) continue;
		const real = node[key].filter(branch => !isAnything(branch));
		if (real.length === node[key].length || real.length === 0) continue;
		if (real.length > 1 || !isRecord(real[0])) node[key] = real;
		else {
			delete node[key];
			for (const name in real[0]) if (!(name in node)) node[name] = real[0][name];
		}
	}
	for (const part of partsOf(node)) withoutUndefined(part);
}

/** An object that names its properties takes no others, unless it says so. */
function close(node) {
	if (!isRecord(node)) return;
	if ([node.type].flat().includes("object") && node.properties !== undefined && !("additionalProperties" in node) && !("patternProperties" in node)) node.additionalProperties = false;
	for (const part of partsOf(node)) close(part);
}

/** The JSON Schema of whatever builder made `parameters`. */
function jsonSchema(parameters) {
	if (isOwnType(parameters)) {
		const schema = structuredClone(parameters.toJsonSchema({ target: "draft-2020-12", fallback: ctx => ctx.base }));
		delete schema.$schema;
		withoutUndefined(schema);
		close(schema);
		return schema;
	}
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
		judged: isOwnType(tool.parameters),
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

/** Whether an extension registered nothing that has to be there before the first picture of the screen. */
const startsLate = extension =>
	["providers", "shortcuts", "composerShapes", "messageRenderers"].every(name => extension[name].size === 0) &&
	["writeFallbacks", "deleteFallbacks", "textRenderers", "thinkingRenderers", "linkSchemes"].every(name => extension[name].length === 0);

function composerSide(shape) {
	try {
		const side = shape.sideWidth(shape.paddingX ?? 0);
		if (Number.isSafeInteger(side) && side >= 0) return side;
	} catch {
		// A broken layout must not prevent registration of other extensions.
	}
}

let sources = new Set();
function describe() {
	const next = new Set(extensions.flatMap(extension => [...extension.providers.values()].filter(config => config.credentials)));
	for (const source of sources) if (!next.has(source)) stopSource(source);
	for (const source of next) startSource(source);
	sources = next;
	const of = (name, make) => extensions.flatMap(extension => [...extension[name]].map(([key, value]) => make(key, value, extension)));
	return {
		extensions: extensions.map(extension => ({
			path: extension.path,
			resolvedPath: extension.resolvedPath,
			label: extension.label,
			linkSchemes: extension.linkSchemes,
			todoBackends: [...extension.todoBackends.keys()],
			startsLate: startsLate(extension),
		})),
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
			sideWidth: composerSide(shape),
			...Object.fromEntries(["description", "statusAttachment", "bottomBar", "bottomBarGap", "filled", "sideBorders", "gutter", "paddingX"].map(key => [key, shape[key]])),
		})),
		fallsBack: { write: extensions.some(extension => extension.writeFallbacks.length > 0), delete: extensions.some(extension => extension.deleteFallbacks.length > 0) },
		drawsText: extensions.some(extension => extension.textRenderers.length > 0),
		todoBackends: of("todoBackends", (id, { label, description, apply }) => ({ id, label, description, apply: apply !== undefined })),
		providers: of("providers", (name, config, extension) => ({
			name,
			path: extension.path,
			config: JSON.parse(JSON.stringify(config)),
			oauthMethods: Object.keys(config.oauth ?? {}).filter(key => typeof config.oauth[key] === "function"),
			functions: Object.keys(config).filter(key => typeof config[key] === "function"),
		})),
	};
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

/** What the type library finds wrong with the arguments, each with its place; nothing for a schema of another kind. */
function judge({ name, params }) {
	const { tool } = findTool(name);
	const result = isOwnType(tool.parameters) ? tool.parameters(params) : undefined;
	return { faults: result instanceof OmpErrors ? result.map(({ path, message }) => ({ place: path.length === 0 ? "root" : path.map(String).join("/"), message })) : [] };
}

/** The arguments as the schema's own parser hands them over, defaults and transformations applied. Fields at the top that it drops stay. */
function parsed(parameters, params) {
	if (typeof parameters?.safeParse === "function") {
		const result = parameters.safeParse(params);
		return result.success ? result.data : params;
	}
	if (typeof parameters !== "function") return params;
	const result = parameters(structuredClone(params));
	if (result instanceof OmpErrors) return params;
	return isRecord(params) && isRecord(result) ? { ...params, ...result } : result;
}

async function callTool({ name, callId, params, session }, { signal, id }) {
	const { tool, isCustom } = findTool(name);
	const context = [];
	const ctx = api.createContext({ signal, context, nativeTool: !isCustom && isNative(name) ? name : undefined });
	const input = parsed(tool.parameters, params);
	const update = partial => tell("update", { id, partial });
	const { result, pending } = isCustom
		? await api.runStaged(session, () => tool.execute(callId, input, update, ctx, signal))
		: { result: await tool.execute(callId, input, signal, update, ctx) };
	return { result: result ?? { content: [] }, context, pending };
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
	const output = renderer?.(message, { expanded }, draw.themeNow());
	// An object with rows of its own owns every column; what omp lays out stands one column in.
	if (draw.hasOwnRows(output)) return rowsIn(draw, output, width, message.customType);
	const drawn = rowsIn(draw, output, Math.max(1, width - 2), message.customType);
	return { ...drawn, rows: drawn.rows?.map(row => (row === "" ? row : ` ${row}`)) };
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
async function composerChrome({ shape: id, rows, cursorRow = 0, width, paddingX, colors = {}, status, imeSafe }) {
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
		if (index === cursorRow) textRow = out.length + (Array.isArray(made) ? 0 : made.textRow);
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

// Keep the callback in its owning module. Only the returned model definitions cross the pipe.
async function providerModels({ name, path }) {
	const provider = extensions.find(extension => extension.path === path)?.providers.get(name);
	if (!provider?.fetchDynamicModels) throw new Error(`No model discovery for ${name}`);
	const key = provider.apiKey;
	// Listing must not run a key command or refresh credentials.
	const token = typeof key === "string" && !key.startsWith("!") ? process.env[key] ?? key : undefined;
	let timer;
	try {
		const deadline = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error("model discovery timed out after 15000ms")), 15000);
		});
		const models = await Promise.race([provider.fetchDynamicModels(token), deadline]);
		return { models };
	} finally {
		clearTimeout(timer);
	}
}

async function providerAuth({ name, path, operation, input }, { signal }) {
	const config = extensions.find(extension => extension.path === path)?.providers.get(name);
	if (!config) throw new Error(`Unknown provider: ${name}`);
	if (["list", "revalidate", "fetch"].includes(operation)) return lent(config, operation, input);
	if (operation === "usage") {
		const params = { ...input, signal };
		if (config.usage.supports && !config.usage.supports(params)) return null;
		return config.usage.fetchUsage(params, { fetch: globalThis.fetch, logger });
	}
	const auth = config.oauth;
	if (operation === "login") {
		const pending = [];
		const note = (kind, data) => pending.push(ask("providerLogin", { kind, data }, signal));
		const result = await auth.login({
			onAuth: data => { note("auth", data); },
			onProgress: data => { note("progress", data); },
			onPrompt: async data => {
				await Promise.all(pending);
				const reply = await ask("providerLogin", { kind: "prompt", data }, signal);
				if (typeof reply !== "string") throw new Error("Login cancelled");
				return reply;
			},
			signal,
		});
		await Promise.all(pending);
		return result;
	}
	if (operation === "refreshToken") return auth.refreshToken(input);
	if (operation === "getApiKey") return auth.getApiKey(input);
	if (operation === "modifyModels") return auth.modifyModels(input.models, input.credentials);
	throw new Error("Unknown provider operation");
}

const JOBS = {
	providerAuth,
	providerStream(request, { id, signal }) {
		const provider = extensions.find(extension => extension.path === request.path)?.providers.get(request.name);
		if (!provider) throw new Error(`Unknown provider: ${request.name}`);
		return runProvider(provider, request, signal, partial => tell("update", { id, partial }));
	},
	providerModels,
	load: async request => ({ ...(await load(request)), registry: describe() }),
	arrange: async request => ({ ...(await arrange(request)), registry: describe() }),
	reload: async request => ({ ...(await reload(request)), registry: describe() }),
	unload() { unload(); describe(); },
	approve,
	judge,
	complete,
	render,
	todoList,
	todoApply,
	emit: ({ event, agent }, { signal }) => emit(event, { signal, agent }),
	tool: callTool,
	settleStaged: api.settleStaged,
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
	agentLetter,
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
