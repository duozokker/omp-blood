// `ctx.sessionManager`: the open session, read only. Its entries come from the session file, or from omp while nothing is stored.
import * as fs from "node:fs";
import * as path from "node:path";
import { askNow } from "./wire.mjs";

function readFile(file) {
	try {
		return fs
			.readFileSync(file, "utf8")
			.split("\n")
			.filter(Boolean)
			.flatMap(line => {
				try {
					return [JSON.parse(line)];
				} catch {
					return [];
				}
			});
	} catch {
		return [];
	}
}

export function createSessionManager(facts) {
	const fact = name => askNow("session", { name });
	const branch = () => fact("branch") ?? [];
	const records = () => {
		const file = fact("file");
		return file ? readFile(file) : [];
	};
	const entries = () => {
		const stored = records().filter(record => record.type !== "session" && typeof record.id === "string");
		return stored.length > 0 ? stored : branch();
	};
	const find = id => entries().find(entry => entry.id === id);
	const labels = () => {
		const found = new Map();
		for (const entry of entries()) if (entry.type === "label") found.set(entry.targetId, entry.label || undefined);
		return found;
	};
	const manager = {
		getCwd: () => facts.cwd,
		getRecordedCwd: () => manager.getHeader()?.cwd ?? facts.cwd,
		getSessionId: () => fact("id") ?? "",
		getSessionFile: () => fact("file") || undefined,
		getSessionDir: () => {
			const file = fact("file");
			return file ? path.dirname(file) : "";
		},
		getArtifactsDir: () => fact("file")?.replace(/\.jsonl$/, "") || null,
		getSessionName: () => fact("name") || undefined,
		getHeader: () => records().find(record => record.type === "session") ?? null,
		getLeafId: () => branch().at(-1)?.id ?? null,
		getLeafEntry: () => branch().at(-1),
		getEntry: find,
		getLabel: id => labels().get(id),
		getEntries: entries,
		getBranch: fromId => {
			if (fromId === undefined) return branch();
			const all = new Map(entries().map(entry => [entry.id, entry]));
			const line = [];
			for (let entry = all.get(fromId); entry && !line.includes(entry); entry = all.get(entry.parentId)) line.push(entry);
			return line.reverse();
		},
		getTree: () => {
			const names = labels();
			const nodes = new Map(entries().map(entry => [entry.id, { entry, children: [], label: names.get(entry.id) }]));
			const roots = [];
			for (const node of nodes.values()) (nodes.get(node.entry.parentId)?.children ?? roots).push(node);
			return roots;
		},
		getUsageStatistics: () => {
			const sum = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, premiumRequests: 0, cost: 0 };
			for (const { message } of entries()) {
				if (message?.role !== "assistant" || !message.usage) continue;
				for (const key of ["input", "output", "cacheRead", "cacheWrite", "totalTokens", "premiumRequests"]) sum[key] += message.usage[key] ?? 0;
				sum.cost += message.usage.cost?.total ?? 0;
			}
			return sum;
		},
	};
	return manager;
}
