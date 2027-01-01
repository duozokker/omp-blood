// Todo backends: omp keeps the list, the chosen backend is told about it and may refuse a change.
import { extensions, reportError, textOf } from "./api.mjs";
import { limits, runHandler } from "./dispatch.mjs";

const APPLY_MS = 10_000;
let pending;
let busy = false;
let missing;
const shadowed = new Set();

/** The first registration of an id counts. */
const ownerOf = id => extensions.find(extension => extension.todoBackends.has(id));

async function replace({ backend: id, phases }) {
	const owner = ownerOf(id);
	if (!owner) {
		if (missing !== id) reportError("<todo.backend>", "todo_backend", `No enabled extension registers the todo backend "${id}"; the todo list is not mirrored.`);
		missing = id;
		return;
	}
	missing = undefined;
	if (!shadowed.has(id)) {
		for (const other of extensions) {
			if (other === owner || !other.todoBackends.has(id)) continue;
			shadowed.add(id);
			reportError(other.path, "todo_backend", `This extension's todo backend "${id}" is ignored: an extension loaded earlier registers the same id.`);
		}
	}
	await runHandler(owner, (event, ctx) => owner.todoBackends.get(id).replace(event.phases, ctx), { type: "todo_backend", phases });
}

/** One call at a time; lists that change meanwhile collapse into the newest. */
export async function todoList(request) {
	pending = request;
	if (busy) return;
	busy = true;
	try {
		while (pending) {
			const next = pending;
			pending = undefined;
			await replace(next);
		}
	} finally {
		busy = false;
	}
}

/** `{}` lets the change through, `{refused}` is the backend's no, `{timeout}` and `{failed}` leave it undecided. */
export async function todoApply({ backend: id, change }, { signal }) {
	const owner = ownerOf(id);
	const chosen = owner?.todoBackends.get(id);
	if (!chosen?.apply) return {};
	const limit = Math.min(APPLY_MS, limits.handler);
	const decide = async (event, ctx) => {
		const answer = await chosen.apply(event.change, ctx);
		return answer?.block ? { refused: typeof answer.reason === "string" ? answer.reason : "" } : { accepted: true };
	};
	const failed = (_reason, error) => (error === undefined ? { timeout: limit } : { failed: textOf(error) });
	return (await runHandler(owner, decide, { type: "todo_backend_apply", change }, { limit, signal, failed })) ?? { aborted: true };
}
