// Streams returned by command-backed providers can already have events queued
// when the host starts reading, or produce them later as the command runs.
export class AssistantMessageEventStream {
	#queue = [];
	#head = 0;
	#waiting = [];
	#result = Promise.withResolvers();
	#failure;
	done = false;

	constructor() {
		this.#result.promise.catch(() => {});
	}

	push(event) {
		if (this.done) return;
		const waiter = this.#waiting.shift();
		if (waiter) waiter.resolve({ value: event, done: false });
		else this.#queue.push(event);
		if (event.type === "done") this.end(event.message);
		if (event.type === "error") this.end(event.error);
	}

	end(result) {
		if (this.done) return;
		this.done = true;
		if (result === undefined) this.#result.reject(new Error("Stream ended without a final result"));
		else this.#result.resolve(result);
		for (const waiter of this.#waiting.splice(0)) waiter.resolve({ done: true });
	}

	fail(error) {
		if (this.done) return;
		this.done = true;
		this.#failure = error;
		this.#result.reject(error);
		for (const waiter of this.#waiting.splice(0)) waiter.reject(error);
	}

	result() { return this.#result.promise; }

	async *[Symbol.asyncIterator]() {
		for (;;) {
			if (this.#head < this.#queue.length) {
				const event = this.#queue[this.#head++];
				if (this.#head === this.#queue.length) {
					this.#queue.length = 0;
					this.#head = 0;
				}
				yield event;
			} else if (this.#failure) throw this.#failure;
			else if (this.done) return;
			else {
				const waiter = Promise.withResolvers();
				this.#waiting.push(waiter);
				const next = await waiter.promise;
				if (next.done) return;
				yield next.value;
			}
		}
	}
}

// Only the registered transport receives the resolved request options.
// Headers and credentials stay out of progress events.
export async function runProvider(provider, { model, context, options }, signal, update) {
	const stream = provider.stream ?? provider.streamSimple;
	const events = await stream(model, context, { ...options, signal });
	for await (const event of events) {
		if (event.type === "done") return event.message;
		if (event.type === "error") return event.error;
		const { type, contentIndex, delta, toolCall } = event;
		const call = type === "toolcall_start" ? event.partial?.content?.[contentIndex] : toolCall;
		update({ type, contentIndex, delta, toolCall: call });
	}
	if (events.result) return await events.result();
	throw new Error("Stream ended without a final result");
}

// A source owns its tokens. No refresh token is accepted or stored here.
// Removing a registration stops its timer and forgets the entire roster.
const sources = new WeakMap();
export function stopSource(config) {
	if (!config) return;
	const state = sources.get(config);
	if (state) clearInterval(state.timer);
	sources.delete(config);
}

export function startSource(config) {
	const source = config?.credentials;
	if (!source || sources.has(config)) return;
	const state = { rows: new Map(), pending: undefined };
	sources.set(config, state);
	const poll = () => {
		if (state.pending) return state.pending;
		state.pending = Promise.resolve().then(() => source.list()).then(rows => {
			const next = new Map();
			for (const { key, credential } of rows) {
				if (typeof key !== "string" || !key || !credential?.access) continue;
				const { refresh, refreshToken, ...fields } = credential;
				next.set(key, fields);
			}
			state.rows = next;
		}).catch(() => {}).finally(() => { state.pending = undefined; });
		return state.pending;
	};
	state.poll = poll;
	poll();
	state.timer = setInterval(poll, source.pollMs ?? 60_000);
	state.timer.unref?.();
}

export async function lent(config, operation, key) {
	const state = sources.get(config);
	if (!state) return null;
	if (operation === "revalidate") await state.poll();
	if (operation !== "fetch") return Array.from(state.rows, ([key, credential]) => ({ key, credential }));
	const previous = state.rows.get(key);
	if (!previous) return null;
	try {
		const next = await config.credentials.fetch(key);
		if (state.rows.get(key) !== previous) return state.rows.get(key) ?? null;
		if (next === null) {
			state.rows.delete(key);
			return null;
		}
		if (next?.access && next.access !== previous.access && (!next.expires || next.expires > Date.now())) {
			const { refresh, refreshToken, ...fields } = next;
			state.rows.set(key, fields);
			return fields;
		}
	} catch { /* A temporary source failure leaves the old token usable until expiry. */ }
	return previous.expires && previous.expires <= Date.now() ? null : previous;
}
