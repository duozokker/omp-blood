// Imports of omp's own packages, under every scope they were published with, get the host's copies. bun and node differ here.
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SDK = path.join(here, "sdk.mjs");
const ARKTYPE = path.join(here, "arktype.mjs");
const ZOD = path.join(here, "zod.mjs");
const TUI = path.join(here, "tui.mjs");
const TYPEBOX = path.join(here, "typebox.mjs");

const HOST =
	/^@(oh-my-pi|mariozechner|earendil-works)\/(pi-agent-core|pi-ai|pi-catalog|pi-coding-agent|pi-natives|pi-tui|pi-utils|omptype)(\/.*)?$/;
const TYPEBOX_NAMES = /^(@sinclair\/typebox|typebox)$/;
const ANY = new RegExp(`${HOST.source}|${TYPEBOX_NAMES.source}`);

const noPiTui = (specifier, importer) =>
	`${importer} imports "${specifier}", which omp no longer provides: its component API was replaced by the reactive @oh-my-pi/pi-tui. ` +
	`Return pi-tui nodes (JSX from "@oh-my-pi/pi-tui") or a { render(width): string[] } rows object from renderers, ctx.ui.custom and ctx.ui.setWidget; ` +
	`replace ctx.ui.setEditorComponent with the ctx.ui.composer hooks; import Theme types from "@oh-my-pi/pi-coding-agent". ` +
	`See docs/extensions.md#migrating-from-pi-tui.`;

/** The host's file for an import, or nothing when it is not omp's. */
export function hostFile(specifier, importer = "An extension") {
	if (TYPEBOX_NAMES.test(specifier)) return TYPEBOX;
	const match = HOST.exec(specifier);
	if (!match) return undefined;
	const [, scope, name, rest = ""] = match;
	if (name === "pi-tui") {
		if (scope !== "oh-my-pi") throw new Error(noPiTui(specifier, importer));
		return TUI;
	}
	if (name === "omptype") return rest === "/zod" ? ZOD : rest === "/typebox" ? TYPEBOX : ARKTYPE;
	if (name === "pi-utils" && rest === "/chalk") return path.join(here, "chalk.mjs");
	return SDK;
}

const TYPESCRIPT = /\.[mc]?ts$/;
const NAMED_IMPORT = /(\bimport\s+(?:[\w$]+\s*,\s*)?\{)([^}]*)(\}\s*from\s*["']([^"']+)["'])/g;

/** Types imported without the word `type`: node keeps the names, and the host's modules do not have them. */
function withoutTypes(source, has) {
	return source.replace(NAMED_IMPORT, (whole, head, names, tail, specifier) => {
		if (!ANY.test(specifier)) return whole;
		const known = has(specifier);
		return head + names.split(",").filter(name => !name.trim() || known.has(name.trim().split(/\s+as\s+/)[0])).join(",") + tail;
	});
}

async function hookNode() {
	const { createRequire, registerHooks, stripTypeScriptTypes } = await import("node:module");
	if (!registerHooks || !stripTypeScriptTypes) throw new Error(`Extensions need bun, or node 22.15 or later (this is node ${process.versions.node})`);
	const known = new Map();
	for (const file of [SDK, ARKTYPE, ZOD, TYPEBOX]) known.set(file, new Set(Object.keys(await import(pathToFileURL(file).href))));
	const require = createRequire(import.meta.url);
	const exported = specifier => {
		const file = hostFile(specifier);
		// Large and rarely used, so it is not read before somebody asks.
		if (file === TUI && !known.has(TUI)) known.set(TUI, new Set(Object.keys(require(TUI))));
		return known.get(file) ?? new Set();
	};
	const candidates = base => [".ts", ".js", ".mjs", ".mts", "/index.ts", "/index.js"].map(end => base + end);
	registerHooks({
		resolve(specifier, context, next) {
			const file = ANY.test(specifier) && hostFile(specifier, context.parentURL?.startsWith("file:") ? fileURLToPath(context.parentURL) : undefined);
			if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
			try {
				return next(specifier, context);
			} catch (error) {
				// bun finds `./other` and `./other.js` written in TypeScript; node does not.
				if (!/^\.{0,2}\//.test(specifier) || !context.parentURL?.startsWith("file:")) throw error;
				const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
				const found = [base.replace(/\.(m?)js$/, ".$1ts"), ...candidates(base)].find(name => fs.statSync(name, { throwIfNoEntry: false })?.isFile());
				if (!found) throw error;
				return { url: pathToFileURL(found).href, shortCircuit: true };
			}
		},
		load(url, context, next) {
			if (!url.startsWith("file:")) return next(url, context);
			const file = fileURLToPath(url.split("?")[0]);
			if (/\.[jt]sx$/.test(file)) throw new Error(`JSX extensions need bun: ${file}`);
			if (!TYPESCRIPT.test(file)) return next(url, context);
			const source = withoutTypes(stripTypeScriptTypes(fs.readFileSync(file, "utf8"), { mode: "transform" }), exported);
			return { format: file.endsWith(".cts") ? "commonjs" : "module", source, shortCircuit: true };
		},
	});
}

// bun asks no hook about bare names, but takes modules under fixed ones. So the imports of an extension's own files are looked up first.
const provided = new Set();
const seen = new Set();

async function provide(specifier, importer) {
	if (provided.has(specifier)) return;
	const file = hostFile(specifier, importer);
	if (!file) return;
	const exports = { ...(await import(pathToFileURL(file).href)) };
	exports.default ??= exports;
	provided.add(specifier);
	Bun.plugin({ name: specifier, setup: build => build.module(specifier, () => ({ exports, loader: "object" })) });
}

async function provideFor(file) {
	if (seen.has(file) || !/\.[mc]?[jt]sx?$/.test(file) || !fs.existsSync(file)) return;
	seen.add(file);
	const loader = /x$/.test(file) ? "tsx" : "ts";
	if (loader === "tsx") for (const name of JSX) await provide(name, file);
	for (const { path: name } of new Bun.Transpiler({ loader }).scanImports(fs.readFileSync(file, "utf8"))) {
		if (ANY.test(name)) await provide(name, file);
		else if (/^\.{0,2}\//.test(name)) await provideFor(tryResolve(name, path.dirname(file)));
	}
}

function tryResolve(name, from) {
	try {
		return Bun.resolveSync(name, from);
	} catch {
		return "";
	}
}

/** Names bun itself puts into a file with JSX. */
const JSX = ["jsx-runtime", "jsx-dev-runtime"].map(name => `@oh-my-pi/pi-tui/${name}`);

/** Names that packages below `node_modules` ask for, where nothing is looked up. */
const COMMON = ["oh-my-pi", "mariozechner", "earendil-works"].flatMap(scope =>
	["pi-coding-agent", "pi-ai", "pi-agent-core", "pi-utils"].map(name => `@${scope}/${name}`),
);

export const hookImports = async () => {
	if (!process.versions.bun) return hookNode();
	for (const name of [...COMMON, "@oh-my-pi/omptype", "@oh-my-pi/omptype/zod", "@sinclair/typebox", "typebox"]) await provide(name);
};

/** Imports a module; `fresh` evaluates its entry file again. */
export async function importModule(file, fresh) {
	const real = fs.existsSync(file) ? fs.realpathSync(file) : file;
	const wrong = [file, real].find(name => name.includes("?"));
	if (wrong) {
		const via = wrong === file ? "" : ` (its real path ${real})`;
		throw new Error(`Cannot load ${file}${via}: Bun cannot load a module from a path that contains "?". Move the files to a directory whose path has no "?".`);
	}
	if (process.versions.bun) {
		try {
			await provideFor(file);
		} catch (error) {
			seen.clear();
			throw error;
		}
	}
	const url = pathToFileURL(file).href;
	if (!fresh) return import(url);
	// bun 1.4 answers a file URL with another query from its cache, but not a path with one.
	return import(`${process.versions.bun ? file : url}?omp=${fresh}`);
}
