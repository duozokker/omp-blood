// What extensions import from omp's packages at run time (`pi.pi` too). Types need nothing; a name that is missing here fails the import.
import * as os from "node:os";
import * as path from "node:path";
import { ask, askNow, tell } from "./wire.mjs";

export { AssistantMessageEventStream } from "./provider.mjs";
export { type } from "./arktype.mjs";
export { Type } from "./typebox.mjs";
export { default as chalk } from "./chalk.mjs";

export const VERSION = "19.9.1";
export const APP_NAME = "omp";
export const CONFIG_DIR_NAME = ".omp";

const log = level => (message, context) => tell("log", { level, message: String(message), context });
export const logger = { debug: log("debug"), info: log("info"), warn: log("warn"), error: log("error"), time: (_label, run, ...args) => run(...args) };

export const isRecord = value => typeof value === "object" && value !== null && !Array.isArray(value);
export const isEnoent = error => error?.code === "ENOENT";

const configRoot = () => {
	const root = path.join(os.homedir(), process.env.PI_CONFIG_DIR || ".omp");
	const profile = (process.env.OMP_PROFILE ?? process.env.PI_PROFILE ?? "").trim();
	return profile && profile !== "default" ? path.join(root, "profiles", profile) : root;
};
export const getAgentDir = () => process.env.PI_CODING_AGENT_DIR || path.join(configRoot(), "agent");
export const getProjectDir = () => process.cwd();
export const getSettingsPath = () => path.join(getAgentDir(), "config.yml");

export const isToolCallEventType = (name, event) => event.toolName === name;
const resultOf = name => event => event.toolName === name;
export const isBashToolResult = resultOf("bash");
export const isReadToolResult = resultOf("read");
export const isEditToolResult = resultOf("edit");
export const isWriteToolResult = resultOf("write");
export const isGrepToolResult = resultOf("grep");
export const isGlobToolResult = resultOf("glob");
export const isFindToolResult = resultOf("glob");

export const joinTextContent = (content, separator = "\n") =>
	content
		.filter(block => block.type === "text")
		.map(block => block.text)
		.join(separator);

const SUMMARY_RESULT_CHARS = 2000;
function resultText(content) {
	const text = joinTextContent(content, "");
	return text.length <= SUMMARY_RESULT_CHARS ? text : `${text.slice(0, SUMMARY_RESULT_CHARS)}\n\n[... ${text.length - SUMMARY_RESULT_CHARS} more characters truncated]`;
}
const callText = call =>
	`${call.name}(${Object.entries(call.arguments)
		.map(([key, value]) => `${key}=${JSON.stringify(value) ?? "null"}`)
		.join(", ")})`;

/** The conversation as text, for a summary. */
export function serializeConversation(messages) {
	const useless = new Set(messages.filter(m => m.role === "toolResult" && m.useless === true && m.isError !== true).map(m => m.toolCallId));
	const parts = [];
	for (const message of messages) {
		if (message.role === "user") {
			const text = typeof message.content === "string" ? message.content : joinTextContent(message.content, "");
			if (text) parts.push(`[User]: ${text}`);
		} else if (message.role === "assistant") {
			const of = (type, key) => message.content.filter(block => block.type === type).map(block => block[key]);
			const thinking = of("thinking", "thinking");
			const text = of("text", "text");
			const calls = message.content.filter(block => block.type === "toolCall" && !useless.has(block.id));
			if (thinking.length > 0) parts.push(`[Think]: ${thinking.join("\n")}`);
			if (text.length > 0) parts.push(`[Assistant]: ${text.join("\n")}`);
			if (calls.length > 0) parts.push(`[Tool Call]: ${calls.map(callText).join("; ")}`);
		} else if (message.role === "toolResult" && !useless.has(message.toolCallId)) {
			const text = resultText(message.content);
			if (text) parts.push(`[Tool Result]: ${text}`);
		}
	}
	return parts.join("\n\n");
}

/** The messages as a model gets them: omp converts the roles it added. */
export const convertToLlm = messages => askNow("convert", { messages });

/** One request to a model of omp's catalogue, signed in by omp. */
export const complete = (model, context, options = {}) => {
	const { signal, apiKey: _apiKey, ...rest } = options;
	return ask("complete", { model: `${model.provider}/${model.id}`, context, options: rest }, signal);
};
export const completeSimple = complete;

export const defineTool = tool => tool;
