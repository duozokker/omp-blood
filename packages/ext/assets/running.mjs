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

export function stopJob({ job, shutdown = false }) {
	const open = jobs.get(job);
	if (!open) return;
	open.isShutdown = shutdown;
	open.stop.abort();
}

/** `agent` is the one the context serves: modes belong to the main one. */
export function createRunning(facts, agent) {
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
				getState: () => structuredClone(facts.sessionModes),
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
			submit: request => ask("annotate", { ...request, open: false }),
			open: request => ask("annotate", { ...request, open: true }),
		},
		startAsyncJob: facts.jobs === false ? undefined : startAsyncJob,
	};
}
