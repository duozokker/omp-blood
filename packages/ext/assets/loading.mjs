// Which modules are in force: the first load, a change of the folder or the settings, and loading everything again.
import * as api from "./api.mjs";
import { endThem, limits, startThem } from "./dispatch.mjs";
import { importModule } from "./resolve.mjs";

const { codeCommands, customTools, extensions, facts, flagValues, textOf } = api;

/** Every extension in load order, also those at rest; `extensions` has only the active ones. */
const all = [];
/** Files that were loaded or failed; they are not evaluated again without a reload. */
const tried = new Set();
/** Files that the folders and the settings of this session decide about. */
const governed = new Set();
/** The custom tools of each folder the session was in. */
const toolsOf = new Map();

const fileOf = path => api.resolveFile(path, facts.cwd);
const errors = [];
/** Names of omp's own tools, which an extension's tool may take over. */
let natives = new Set();
export const isNative = name => natives.has(name);
const fail = (kind, path, error) => errors.push({ kind, path, error });

/** Lets a module's factory register what it has; the extension, or the reason why there is none. */
async function bind(path, file, factory) {
	const extension = api.createExtension(path, file);
	extension.factory = factory;
	try {
		await factory(api.createApi(extension));
		return { extension };
	} catch (error) {
		extension.disposeEvents();
		return { error: `Failed to load extension: ${textOf(error)}` };
	}
}

async function makeExtension(path, fresh) {
	const file = fileOf(path);
	try {
		const module = await importModule(file, fresh);
		const nested = typeof module.default === "object" ? module.default?.default : undefined;
		const factory = [module.default, nested].find(candidate => typeof candidate === "function");
		if (!factory) return { error: `Extension does not export a valid factory function: ${path}` };
		return await bind(path, file, factory);
	} catch (error) {
		return { error: `Failed to load extension: ${textOf(error)}` };
	}
}

/** Loads extensions one after another in the given order. One that fails is reported, and `instead` may make another for it. */
async function loadExtensions(paths, fresh, instead) {
	// Imports may run side by side; factories do not.
	await Promise.allSettled(paths.map(path => importModule(fileOf(path), fresh)));
	const made = [];
	for (const path of paths) {
		let result = await makeExtension(path, fresh);
		if (result.error) {
			fail("extension", path, result.error);
			result = (await instead?.(path)) ?? result;
		}
		if (result.extension) made.push(result.extension);
	}
	return made;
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
	const file = fileOf(path);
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

async function loadTools(paths, fresh) {
	const taken = new Set(natives);
	for (const path of paths) await loadTool(path, taken, fresh);
}

async function begin({ builtins = [], flags = {}, limits: given }) {
	Object.assign(limits, given);
	for (const [name, value] of Object.entries(flags)) flagValues.set(name, value);
	errors.length = 0;
	natives = new Set(builtins);
	// The theme of contexts is not asynchronous, so what draws is there before the first module.
	if (facts.hasUI) await api.loadDrawing();
}

/** The first load of a session, or its second part: what may come after the first picture of the screen. */
export async function load(request) {
	await begin(request);
	const { paths = [], tools = [], commands = [] } = request;
	const made = await loadExtensions(paths);
	for (const command of commands) await loadCommand(command);
	await loadTools(tools);
	join(made);
	await startThem(made);
	for (const path of paths) tried.add(fileOf(path));
	if (tools.length > 0 || !toolsOf.has(facts.cwd)) toolsOf.set(facts.cwd, [...customTools]);
	return { errors: [...errors] };
}

function join(made) {
	all.push(...made);
	extensions.push(...made);
}

/**
 * Follows a change of the folder or of the settings. `paths` are to be active now, `governed` is everything that could be found
 * here if nothing were switched off. What was found before and is not wanted now rests with all it knows; what comes back goes on
 * as it was. Only modules nobody has tried yet are evaluated. Tools of `tools` folders form one set for each folder.
 */
export async function arrange(request) {
	await begin(request);
	const wanted = new Set(request.paths.map(fileOf));
	for (const path of request.governed) governed.add(fileOf(path));
	const fresh = request.paths.filter(path => !tried.has(fileOf(path)));
	for (const path of fresh) tried.add(fileOf(path));
	const made = await loadExtensions(fresh);
	all.push(...made);
	const rests = ({ resolvedPath }) => governed.has(resolvedPath) && !wanted.has(resolvedPath);
	extensions.splice(0, extensions.length, ...all.filter(extension => !rests(extension)));
	customTools.length = 0;
	const known = toolsOf.get(facts.cwd);
	if (known) customTools.push(...known);
	else {
		await loadTools(request.tools);
		toolsOf.set(facts.cwd, [...customTools]);
	}
	await startThem(made.filter(extension => !rests(extension)));
	return { errors: [...errors] };
}

let round = 0;

/**
 * Evaluates every module again. The old ones end with a `session_shutdown` first. An extension that does not load any more goes on
 * in its previous version, as a new instance, and is reported all the same.
 */
export async function reload(request) {
	await begin(request);
	const { paths = [], tools = [], commands = [] } = request;
	const before = new Map(all.map(extension => [extension.resolvedPath, extension]));
	await endThem(all, "reload");
	api.clearTimers();
	for (const extension of all) extension.disposeEvents();
	const fresh = `${Date.now()}-${++round}`;
	const made = await loadExtensions(paths, fresh, path => {
		const old = before.get(fileOf(path));
		return old && bind(path, old.resolvedPath, old.factory);
	});
	all.length = extensions.length = customTools.length = codeCommands.length = 0;
	tried.clear();
	toolsOf.clear();
	for (const path of paths) tried.add(fileOf(path));
	join(made);
	for (const command of commands) await loadCommand(command, fresh);
	await loadTools(tools, fresh);
	toolsOf.set(facts.cwd, [...customTools]);
	await startThem(made);
	return { errors: [...errors] };
}

/** Takes everything back, so that `load` starts from nothing. */
export function unload() {
	api.clearTimers();
	api.drawn()?.closeViews();
	for (const extension of all) extension.disposeEvents();
	all.length = extensions.length = customTools.length = codeCommands.length = 0;
	tried.clear();
	governed.clear();
	toolsOf.clear();
}
