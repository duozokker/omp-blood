// How wide text is in a terminal, and cutting and wrapping it: what pi-tui takes from omp's native library, with the same results.
import * as fs from "node:fs";
import { WIDE, ZERO } from "./widths.mjs";

const TAB = 3;
const segmenter = new Intl.Segmenter();
// One escape sequence: OSC, APC, SOS and PM strings, DCS strings (a doubled ESC inside), CSI, and the short ones.
const ESCAPE = /\u001b(?:\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[_X^][^\u0007\u001b]*(?:\u0007|\u001b\\)|P(?:[^\u001b]|\u001b\u001b)*\u001b\\|\[[0-?]*[ -/]*[@-~]|[ -/]*[0-OQ-WYZ\\`-~])/y;
const SIZED = "\u001b]66;";

const inRanges = (ranges, code) => {
	let low = 0;
	let high = ranges.length / 2 - 1;
	while (low <= high) {
		const middle = (low + high) >> 1;
		if (code < ranges[middle * 2]) high = middle - 1;
		else if (code > ranges[middle * 2 + 1]) low = middle + 1;
		else return true;
	}
	return false;
};
const charWidth = code => (code < 0x7f && code >= 0x20 ? 1 : inRanges(ZERO, code) ? 0 : inRanges(WIDE, code) ? 2 : 1);

function graphemeWidth(text, tab) {
	if (text === "\t") return tab;
	const first = charWidth(text.codePointAt(0));
	if (text.length === 1 || (text.length === 2 && text.codePointAt(0) > 0xffff)) return first;
	let width = 0;
	for (const char of text) {
		if (char === "\ufe0f") width = /^[\p{Emoji}]/u.test(text) ? 2 : width;
		else if (char === "\ufe0e" && first === 2) width = 1;
		else width = Math.max(width, charWidth(char.codePointAt(0)));
	}
	return Math.min(width, 2);
}

const sizedWidth = (sequence, tab) => {
	const [meta, ...rest] = sequence.slice(SIZED.length).replace(/(\u0007|\u001b\\)$/, "").split(";");
	const field = name => Number(meta.split(":").find(part => part.startsWith(`${name}=`))?.slice(2)) || 0;
	return (field("s") || 1) * (field("w") || visibleWidth(rest.join(";"), tab));
};

/** The escape sequences of a text and the runs between them. */
function* runs(text) {
	for (let at = 0; at < text.length; ) {
		ESCAPE.lastIndex = at;
		const sequence = text[at] === "\u001b" ? (ESCAPE.exec(text)?.[0] ?? "\u001b") : undefined;
		const next = text.indexOf("\u001b", at);
		const part = sequence ?? text.slice(at, next < 0 ? text.length : next);
		yield { part, isEscape: sequence !== undefined };
		at += part.length;
	}
}

function* graphemes(run, tab) {
	if (/^[ -~]*$/.test(run)) for (const char of run) yield [char, 1];
	else for (const { segment } of segmenter.segment(run)) yield [segment, graphemeWidth(segment, tab)];
}

const escapeWidth = (sequence, tab) => (sequence.startsWith(SIZED) ? sizedWidth(sequence, tab) : 0);

/** Calls `visit(text, width, isEscape)` for every escape sequence and grapheme. */
function walk(text, tab, visit) {
	for (const { part, isEscape } of runs(text)) {
		if (isEscape) visit(part, escapeWidth(part, tab), true);
		else for (const [segment, cells] of graphemes(part, tab)) visit(segment, cells, false);
	}
}

export function visibleWidth(text, tab = TAB) {
	let width = 0;
	walk(text, tab, (_part, cells) => void (width += cells));
	return width;
}

export const Ellipsis = { Unicode: 0, Ascii: 1, Omit: 2 };
const MARKS = ["…", "...", ""];

export function truncateToWidth(text, limit, kind = Ellipsis.Unicode, pad = false, tab = TAB) {
	const width = visibleWidth(text, tab);
	if (width <= limit) return pad ? text + " ".repeat(limit - width) : text;
	const mark = MARKS[kind];
	const room = Math.max(0, limit - mark.length);
	if (room === 0) return pad ? mark.slice(0, limit).padEnd(limit) : mark.slice(0, limit);
	let out = "";
	let used = 0;
	let styled = false;
	for (const { part, isEscape } of runs(text)) {
		if (isEscape) {
			const cells = escapeWidth(part, tab);
			if (used + cells > room) break;
			out += part;
			used += cells;
			styled ||= /^\u001b\[.*m$/s.test(part);
			continue;
		}
		let cut = false;
		for (const [segment, cells] of graphemes(part, tab)) {
			cut = used + cells > room;
			if (cut) break;
			out += segment;
			used += cells;
		}
		if (cut || (used >= room && /^[\0-\x7f]*$/.test(part))) break;
	}
	return `${out}${styled ? "\u001b[0m" : ""}${mark}${pad ? " ".repeat(Math.max(0, limit - used - mark.length)) : ""}`;
}

/** The cells from `start` on, with the escape sequences that count there. `strict` leaves out a wide character over the right edge. */
export function sliceWithWidth(text, start, length, strict = false, tab = TAB) {
	if (length === 0) return { text: "", width: 0 };
	const end = start + length;
	let out = "";
	let width = 0;
	let column = 0;
	let before = "";
	for (const { part, isEscape } of runs(text)) {
		const cells = isEscape ? escapeWidth(part, tab) : 0;
		if (isEscape && cells === 0) {
			// Behind the last column what ends the styles still counts.
			if (column >= end) out += part;
			else if (column >= start) {
				out += before + part;
				before = "";
			} else before += part;
			continue;
		}
		if (column >= end) break;
		for (const [segment, wide] of isEscape ? [[part, cells]] : graphemes(part, tab)) {
			if (column >= end) break;
			if (column >= start && (!strict || column + wide <= end)) {
				out += before + segment;
				before = "";
				width += wide;
			}
			column += wide;
		}
	}
	return { text: out, width };
}

// ── Wrapping ─────────────────────────────────────────────────────────────────

const ATTRIBUTES = [[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [7, "7"], [8, "8"], [9, "9"]];
const ENDS = { 21: [1], 22: [1, 2], 23: [3], 24: [4], 25: [5], 27: [7], 28: [8], 29: [9] };

/** The styles and the link that are open at a place in the text. */
class Open {
	on = new Map();
	fg = "";
	bg = "";
	link = "";

	see(sequence) {
		const link = /^\u001b\]8;[^;]*;(.*?)(?:\u0007|\u001b\\)$/s.exec(sequence);
		if (link) this.link = link[1] ? sequence : "";
		const style = /^\u001b\[([\d;:]*)m$/.exec(sequence);
		if (style) this.style(style[1].split(";").map(part => part.split(":").map(Number)));
	}

	style(params) {
		for (let i = 0; i < params.length; i++) {
			const [code, ...subs] = params[i];
			if (code === 0) {
				this.on.clear();
				this.fg = this.bg = "";
			} else if (code === 4 && subs[0] === 0) this.on.delete(4);
			else if (code <= 9 && code !== 6) this.on.set(code, subs[0] > 1 ? `4:${Math.min(subs[0], 5)}` : String(code));
			else if (ENDS[code]) for (const attribute of ENDS[code]) this.on.delete(attribute);
			else if (code === 39) this.fg = "";
			else if (code === 49) this.bg = "";
			else if (code === 38 || code === 48 || code === 58) {
				const inline = subs.length > 0;
				const rest = inline ? subs : params.slice(i + 1).map(([value]) => value);
				const skip = inline && rest[0] === 2 && rest.length > 4 ? 2 : 1;
				const numbers = rest[0] === 5 ? [rest[1] & 255] : rest[0] === 2 ? rest.slice(skip, skip + 3).map(value => value & 255) : undefined;
				if (!inline) i += numbers ? numbers.length + 1 : 1;
				if (numbers && code === 38) this.fg = `38;${rest[0]};${numbers.join(";")}`;
				if (numbers && code === 48) this.bg = `48;${rest[0]};${numbers.join(";")}`;
			} else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) this.fg = String(code);
			else if ((code >= 40 && code <= 47) || (code >= 100 && code <= 107)) this.bg = String(code);
		}
	}

	/** Opens everything again at the start of a row. */
	again() {
		const codes = [...ATTRIBUTES.map(([key]) => this.on.get(key)), this.fg, this.bg].filter(Boolean);
		return (codes.length > 0 ? `\u001b[${codes.join(";")}m` : "") + this.link;
	}

	/** Ends at a row's end what would be painted into its padding. */
	rowEnd() {
		const codes = [[4, "24"], [9, "29"], [7, "27"]].filter(([key]) => this.on.has(key)).map(([, code]) => code);
		return (codes.length > 0 ? `\u001b[${codes.join(";")}m` : "") + this.linkEnd();
	}

	linkEnd() {
		return this.link ? "\u001b]8;;\u0007" : "";
	}
}

const GLUE = /^[\u00a0\u2007\u202f\u2060\ufeff]/;
const HANGUL = /^[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\uac00-\ud7ff]/;
const NOT_FIRST = /^[!),.:;?\]}’”‥…、。々〻〜゠〉》」』】〕〗〙〛〞〟ゝゞ・ヽヾ！），．：；？］｝｠｡｣､･ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶーㇰ-ㇿｧ-ｰ]/;
const NOT_LAST = /^[([{‘“〈《「『【〔〖〘〚〝（［｛｟｢]/;

/** Runs of spaces, and runs of text without a place to break inside. Chinese and Japanese may break between characters. */
function words(line, tab) {
	const out = [];
	let word = "";
	let waiting = "";
	let last;
	walk(line, tab, (part, cells, isEscape) => {
		if (isEscape && part.length > 1) {
			// What follows text ends its style and stays with it; what follows a space opens the next word.
			if (word === "" || last?.space) waiting += part;
			else word += part;
			return;
		}
		const wide = cells === 2 && !HANGUL.test(part);
		const glue = GLUE.test(part);
		const next = { space: part === " ", wide, closed: cells === 0 || glue || NOT_FIRST.test(part), bound: glue || NOT_LAST.test(part) };
		const breaks = last && (last.space || next.space ? last.space !== next.space : (last.wide || next.wide) && !last.bound && !next.closed);
		if (word !== "" && breaks) {
			out.push(word);
			word = "";
		}
		word += waiting + part;
		waiting = "";
		last = next;
	});
	word += waiting;
	if (word !== "") out.push(word);
	return out;
}

const withoutEnd = row => row.replace(/ +$/, "");

function wrapLine(line, limit, tab) {
	const open = new Open();
	if (visibleWidth(line, tab) <= limit) {
		walk(line, tab, (part, _cells, isEscape) => void (isEscape && open.see(part)));
		return [line + open.linkEnd()];
	}
	const rows = [];
	let row = "";
	let used = 0;
	for (const word of words(line, tab)) {
		const width = visibleWidth(word, tab);
		const blank = /^ *$/.test(word.replace(/\u001b\[[\d;:]*m|\u001b\]8;[^\u0007\u001b]*(?:\u0007|\u001b\\)/g, ""));
		if (width > limit && !blank) {
			if (row !== "") rows.push(row + open.rowEnd());
			row = open.again();
			used = 0;
			walk(word, tab, (part, cells, isEscape) => {
				if (cells > 0 && used > 0 && used + cells > limit) {
					rows.push(row + open.rowEnd());
					row = open.again();
					used = 0;
				}
				row += part;
				used += cells;
				if (isEscape) open.see(part);
			});
			continue;
		}
		if (used + width > limit && used > 0) {
			rows.push(withoutEnd(row) + open.rowEnd());
			row = open.again() + (blank ? "" : word);
			used = blank ? 0 : width;
		} else {
			row += word;
			used += width;
		}
		walk(word, tab, (part, _cells, isEscape) => void (isEscape && open.see(part)));
	}
	if (row !== "") rows.push(row + open.linkEnd());
	return rows.length > 0 ? rows.map(withoutEnd) : [""];
}

export function wrapTextWithAnsi(text, limit, tab = TAB) {
	const open = new Open();
	return text.split("\n").flatMap((line, index) => {
		const rows = wrapLine(index > 0 ? open.again() + line : line, limit, tab);
		walk(line, tab, (part, _cells, isEscape) => void (isEscape && open.see(part)));
		return rows;
	});
}

// ── What drawing takes from bun, for node ────────────────────────────────────

function rgbOf(color) {
	const hex = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(color)?.[1];
	if (hex) return (hex.length === 3 ? [...hex].map(digit => digit + digit) : hex.match(/../g)).map(part => parseInt(part, 16));
	return /^rgb\((\d+), ?(\d+), ?(\d+)\)$/.exec(color)?.slice(1).map(Number);
}

/** The nearest of the 256 colours: the 6×6×6 cube or the grey ramp. */
function paletteIndex(rgb) {
	const steps = [0, 95, 135, 175, 215, 255];
	const distance = other => rgb.reduce((sum, part, i) => sum + (part - other[i]) ** 2, 0);
	const cube = rgb.map(part => steps.reduce((best, step, i) => (Math.abs(part - step) < Math.abs(part - steps[best]) ? i : best), 0));
	const grey = Math.max(0, Math.min(23, Math.round((rgb.reduce((a, b) => a + b) / 3 - 8) / 10)));
	const shade = 8 + grey * 10;
	return distance([shade, shade, shade]) < distance(cube.map(i => steps[i])) ? 232 + grey : 16 + 36 * cube[0] + 6 * cube[1] + cube[2];
}

export const runtime = globalThis.Bun ?? {
	color(color, form) {
		const rgb = rgbOf(String(color));
		if (!rgb) return null;
		if (form === "hex") return `#${rgb.map(part => part.toString(16).padStart(2, "0")).join("")}`;
		if (form === "[rgb]") return rgb;
		return form === "ansi-16m" ? `\u001b[38;2;${rgb.join(";")}m` : `\u001b[38;5;${paletteIndex(rgb)}m`;
	},
	hash: text => [...text].reduce((sum, char) => (Math.imul(sum, 31) + char.codePointAt(0)) >>> 0, 7),
	stripANSI: text => [...runs(text)].map(({ part, isEscape }) => (isEscape ? "" : part)).join(""),
	file: path => ({ text: () => fs.promises.readFile(path, "utf8") }),
};

// ── The rest of the native library that drawing touches ──────────────────────

export const setHangulCompatJamoWidthOverride = () => {};
/** No colours for code: the highlighter is part of omp, not of this host. */
export const supportsLanguage = () => false;
export const highlightCode = code => code;
export const warmHighlighter = async () => undefined;
export class HighlightStream {
	supported = false;
	push = text => text;
	preview = text => text;
}
export const renderMermaidAscii = () => {
	throw new Error("not ported yet: mermaid diagrams in extensions");
};
export const pollFile = () => () => {};

/** The changed words of two lines. */
export function diffWords(before, after) {
	const [a, b] = [before, after].map(text => text.match(/\w+|\s+|[^\w\s]/g) ?? []);
	const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
	for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
	const out = [];
	const add = (value, kind) => {
		const last = out.at(-1);
		if (last && last.added === (kind === "added") && last.removed === (kind === "removed")) last.value += value;
		else out.push({ value, added: kind === "added", removed: kind === "removed" });
	};
	for (let i = 0, j = 0; i < a.length || j < b.length; ) {
		if (i < a.length && j < b.length && a[i] === b[j]) {
			add(a[i++], "same");
			j++;
		} else if (i < a.length && (j === b.length || common[i + 1][j] >= common[i][j + 1])) add(a[i++], "removed");
		else add(b[j++], "added");
	}
	return out;
}
