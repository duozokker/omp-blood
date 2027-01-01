// What `ctx` offers of the running session beyond its messages: approvals, plan reviews, modes, memory, annotations, background jobs.
import { ask, askNow, tell } from "./wire.mjs";

const jobs = new Map();
const approvals = new Map();

export function approvalEvent(event, signal) {
	if (event.type === "tool_approval_requested") {
		event.signal = signal ?? new AbortController().signal;
		approvals.set(event.approvalId, event.signal);
	} else if (event.type === "tool_approval_resolved") {
		approvals.delete(event.approvalId);
	}
}
const LAST_BYTES = 50 * 1024;
const LAST_LINES = 3000;

/** The end of a job's output, as much as job views show. */
function lastPart(text) {
	let part = text.split("\n").slice(-LAST_LINES).join("\n");
	const bytes = Buffer.from(part);
	if (bytes.length > LAST_BYTES) {
		let from = bytes.length - LAST_BYTES;
		while ((bytes[from] & 0xc0) === 0x80) from++;
		part = bytes.subarray(from).toString("utf8");
	}
	return part;
}

/** Registers `run` as a job of the session and answers its id at once; the job's end reaches omp as `job`. */
function startAsyncJob(label, run, options) {
	const jobId = askNow("startJob", { label: String(label), intent: options?.intent });
	const stop = new AbortController();
	const job = { stop, isShutdown: false };
	jobs.set(jobId, job);
	const context = {
		jobId,
		signal: stop.signal,
		isShutdown: () => job.isShutdown,
		reportProgress: async text => tell("job", { id: jobId, progress: lastPart(String(text)) }),
	};
	(async () => run(context))()
		.then(
			text => tell("job", { id: jobId, result: String(text ?? "") }),
			error => tell("job", { id: jobId, error: error instanceof Error ? error.message : String(error) }),
		)
		.finally(() => jobs.delete(jobId));
	return jobId;
}

const agents = new Map();

// A turn owns its signal. A retained callback from an earlier turn cannot append
// to the next turn or settle the next job.
function runAgent(agent, jobId, run) {
	const { id, spec } = agent;
	const stop = new AbortController();
	const job = { stop, isShutdown: false };
	jobs.set(jobId, job);
	agent.job = jobId;
	const active = () => jobs.get(jobId) === job && !stop.signal.aborted;
	const turn = {
		id, jobId, signal: stop.signal, isShutdown: () => job.isShutdown,
		append(messages) {
			const list = Array.isArray(messages) ? messages : [messages];
			if (list.some(m => !["user", "assistant", "toolResult"].includes(m?.role))) {
				throw new TypeError("append takes user, assistant and tool-result messages only.");
			}
			if (active()) tell("job", { id: jobId, messages: list });
		},
		setActivity(text) {
			if (active()) tell("job", { id: jobId, progress: lastPart(String(text)) });
		},
	};
	const end = outcome => {
		if (jobs.get(jobId) !== job) return;
		jobs.delete(jobId);
		agent.job = undefined;
		if (outcome) tell("job", { id: jobId, ...outcome });
		if (!outcome || !spec.onFollowUp || agent.closed) agents.delete(id);
	};
	stop.signal.addEventListener("abort", () => end(), { once: true });
	(async () => run(turn))().then(
		text => end({ result: String(text ?? "") }),
		error => end({ error: error instanceof Error ? error.message : String(error) }),
	);
}

async function startAgent(spec, run) {
	const { name, agent, description, task, model } = spec;
	const { id, jobId } = await ask("startAgent", {
		name, agent, description, task, model, follow: !!spec.onFollowUp, receive: !!spec.onMessage,
	});
	const entry = { id, spec };
	agents.set(id, entry);
	runAgent(entry, jobId, run);
	return {
		id, jobId,
		async close() {
			if (entry.closed || agents.get(id) !== entry) return;
			entry.closed = true;
			await ask("closeAgent", { id });
			if (entry.job) stopJob({ job: entry.job });
			agents.delete(id);
		},
	};
}

export async function agentLetter({ letter: { id, message, jobId } }) {
	const entry = agents.get(id);
	if (!entry || entry.closed) return;
	const { spec } = entry;
	const record = () => {
		if (message.operator && spec.recordOperatorMessages !== false && entry.job) {
			tell("job", { id: entry.job, messages: [{ role: "user", content: message.text, timestamp: Date.now() }] });
		}
	};
	if (jobId) {
		runAgent(entry, jobId, turn => {
			record();
			return spec.onFollowUp(message, turn);
		});
	} else if (spec.onMessage) {
		await spec.onMessage(message);
		record();
	}
}

export function stopJob({ job, shutdown = false }) {
	const open = jobs.get(job);
	if (!open) return;
	open.isShutdown = shutdown;
	open.stop.abort();
}

/** `agent` is the one the context serves: modes belong to the main one. */
export function createRunning(facts, agent) {
    async function annotate(request, open) {
        if (open && facts.mode !== "tui") throw Error(`The annotation overlay needs the interactive TUI (mode "${facts.mode}"); use submit.`);
        const result = await ask("annotate", { ...request, open });
        if (!result) return undefined;
        const editor = facts.mode === "tui" && facts.hasUI;
        const channel = !result.text ? "none" : !request.deliver || request.deliver === "auto"
            ? (result.review || !editor ? "send" : "paste") : request.deliver;
        if (channel === "paste") {
            if (!editor) throw Error(`Cannot paste annotation feedback without an editor (mode "${facts.mode}"); deliver with "send" or "none".`);
            tell("ui", {slot:"paste", text: result.text});
        } else if (channel === "send") {
            tell("act", {what:"sendUserMessage", content: result.text, options: facts.idle ? {} : {deliverAs:"followUp"}});
        }
        return {...result, text: result.text, delivered: channel};
    }
	return {
		getPendingToolApprovals: () => facts.liveContext
			? (askNow("pendingApprovals") ?? []).map(row => ({type: "tool_approval_requested", ...row, signal: approvals.get(row.approvalId)}))
			: facts.pendingApprovals ?? [],
		resolveToolApproval: (approvalId, answer, input) => askNow("resolveApproval", { approvalId, answer, ...input }) ?? false,
		getPendingPlanReview() {
			if (!facts.liveContext) return facts.pendingPlanReview;
			const pending = askNow("pendingPlanReview");
			return pending ? { type: "plan_review_requested", ...pending } : undefined;
		},
		resolvePlanReview: (reviewId, choice, input) => askNow("resolvePlanReview", { reviewId, choice, ...input }) ?? false,
		openPlanReview: async () => (await ask("openPlanReview")) === true,
		get sessionModes() {
			if (agent.kind === "sub" || !facts.sessionModes) return undefined;
			return {
				getState: () => facts.liveContext ? askNow("sessionModes") : structuredClone(facts.sessionModes),
				set: request => ask("setSessionMode", { request }),
			};
		},
		get memory() {
			if (!facts.memory) return undefined;
			return {
				status: () => ask("memoryStatus"),
				search: (query, options) => ask("memorySearch", { query, ...options }),
				save: input => ask("memorySave", typeof input === "string" ? { content: input } : input),
			};
		},
		annotations: {
			submit: request => annotate(request, false),
			open: request => annotate(request, true),
		},
		startAgent: facts.jobs === false || agent.kind === "sub" ? undefined : startAgent,
		startAsyncJob: facts.jobs === false ? undefined : startAsyncJob,
	};
}
