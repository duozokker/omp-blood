// The line to omp: one JSON object per line, from omp on stdin, to omp on stdout behind a record separator.
// A second thread reads stdin, so that a synchronous question (`askNow`) can wait for its answer while nothing else runs.
import * as fs from "node:fs";
import { isMainThread, MessageChannel, receiveMessageOnPort, Worker, workerData } from "node:worker_threads";

const MARK = "\u001e";

function readForever({ port, bell }) {
	const signal = new Int32Array(bell);
	const chunk = Buffer.allocUnsafe(1 << 16);
	let pending = [];
	const post = line => {
		port.postMessage(line);
		Atomics.add(signal, 0, 1);
		Atomics.notify(signal, 0);
	};
	for (;;) {
		let n = 0;
		try {
			n = fs.readSync(0, chunk, 0, chunk.length, null);
		} catch (error) {
			if (error.code === "EAGAIN") {
				Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
				continue;
			}
			if (error.code !== "EOF") pending = [];
		}
		if (n === 0) return post(null);
		let from = 0;
		for (let at = chunk.indexOf(10, from); at >= 0 && at < n; at = chunk.indexOf(10, from)) {
			post(Buffer.concat([...pending, chunk.subarray(from, at)]).toString("utf8"));
			pending = [];
			from = at + 1;
		}
		if (from < n) pending.push(Buffer.from(chunk.subarray(from, n)));
	}
}

if (!isMainThread && workerData?.ompReader) readForever(workerData);

function writeAll(text) {
	const bytes = Buffer.from(text);
	for (let at = 0; at < bytes.length; ) {
		try {
			at += fs.writeSync(1, bytes, at);
		} catch (error) {
			if (error.code !== "EAGAIN") throw error;
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1);
		}
	}
}

// What JSON cannot say must not end the session: functions vanish, cycles and big integers become text.
function encode(value) {
	try {
		return JSON.stringify(value);
	} catch {
		const open = [];
		return JSON.stringify(value, function (_key, item) {
			if (typeof item === "bigint") return item.toString();
			if (typeof item !== "object" || item === null) return item;
			while (open.length > 0 && open.at(-1) !== this) open.pop();
			if (open.includes(item)) return "[Circular]";
			open.push(item);
			return item;
		});
	}
}

export function send(message) {
	writeAll(`${MARK}${encode(message)}\n`);
}

/** Something omp should know and does not answer. */
export const tell = (what, args = {}) => send({ tell: what, ...args });

const waiting = new Map();
let lastAsk = 0;
let port;
let signal;
let onMessage;
const held = [];

function failure(message) {
	return Object.assign(new Error(message.error), message.code ? { code: message.code } : {});
}

/** A question to omp; the answer may take as long as a person does. */
export function ask(what, args = {}, abort) {
	const id = ++lastAsk;
	const { promise, resolve, reject } = Promise.withResolvers();
	waiting.set(id, { resolve, reject });
	send({ ask: id, what, args });
	if (abort) {
		const stop = () => send({ tell: "unask", ask: id });
		if (abort.aborted) stop();
		else abort.addEventListener("abort", stop, { once: true });
	}
	return promise;
}

/** A question omp answers at once, for the parts of the API that are not asynchronous. */
export function askNow(what, args = {}) {
	const id = ++lastAsk;
	send({ ask: id, what, args, now: true });
	for (;;) {
		const seen = Atomics.load(signal, 0);
		const next = receiveMessageOnPort(port);
		if (!next) {
			Atomics.wait(signal, 0, seen, 1000);
			continue;
		}
		if (next.message === null) process.kill(process.pid, "SIGKILL");
		const message = JSON.parse(next.message);
		if (message.reply !== id) {
			held.push(message);
			setImmediate(drainHeld);
			continue;
		}
		if (message.error !== undefined) throw failure(message);
		return message.value ?? undefined;
	}
}

function take(message) {
	if (message.reply === undefined) return onMessage(message);
	const open = waiting.get(message.reply);
	waiting.delete(message.reply);
	if (!open) return;
	if (message.error !== undefined) open.reject(failure(message));
	else open.resolve(message.value ?? undefined);
}

function drainHeld() {
	while (held.length > 0) take(held.shift());
}

/** Starts reading. `handler` gets everything that is no answer, `closed` runs when omp is gone. */
export function listen(handler, closed) {
	onMessage = handler;
	const channel = new MessageChannel();
	const bell = new SharedArrayBuffer(4);
	port = channel.port1;
	signal = new Int32Array(bell);
	port.on("message", line => {
		if (line === null) return closed();
		const message = JSON.parse(line);
		drainHeld();
		take(message);
	});
	new Worker(new URL(import.meta.url), {
		workerData: { ompReader: true, port: channel.port2, bell },
		transferList: [channel.port2],
	});
}

/** An extension may end the process. The reading thread would hold it up until stdin closes, so omp is asked to close it. */
export function exitThroughOmp() {
	const end = process.exit.bind(process);
	process.exit = (code = process.exitCode ?? 0) => {
		tell("exit");
		for (;;) {
			const seen = Atomics.load(signal, 0);
			const next = receiveMessageOnPort(port);
			if (next?.message === null) return end(code);
			if (!next) Atomics.wait(signal, 0, seen, 1000);
		}
	};
	return end;
}

/** Everything a module prints goes through omp, which knows whether stdout is free. */
export function captureConsole() {
	const through = stream => (chunk, encoding, done) => {
		tell("print", { stream, text: typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8") });
		const callback = typeof encoding === "function" ? encoding : done;
		if (typeof callback === "function") queueMicrotask(callback);
		return true;
	};
	process.stdout.write = through("stdout");
	process.stderr.write = through("stderr");
	const print = stream => (...args) => tell("print", { stream, text: `${formatLog(args)}\n` });
	for (const name of ["log", "info", "debug"]) console[name] = print("stdout");
	for (const name of ["warn", "error", "trace"]) console[name] = print("stderr");
}

let formatLog = args => args.map(String).join(" ");
if (isMainThread) {
	const { format } = await import("node:util");
	formatLog = args => format(...args);
}
