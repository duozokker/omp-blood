// Test data only, never shipped: runs upstream's own schema rules over made-up tool parameters and prints both for
// `google_schema_tests.blood`.   bun schemas.ts > schemas.json        (with upstream's packages in a node_modules above this file)
import { normalizeSchemaForGoogle, normalizeSchemaForMCP, sanitizeSchemaForCursor, sanitizeSchemaForOllama } from "@oh-my-pi/pi-ai/utils/schema";

let seed = 11;
const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const pick = <T>(list: readonly T[]): T => list[roll(list.length)]!;
const maybe = (o: any, key: string, value: () => unknown, odds = 4) => { if (roll(odds) === 0) o[key] = value(); };

const TYPES = ["string", "number", "integer", "boolean", "null", "array", "object"];
// Not among them: `nullable` and `const`. Upstream loses parameters with these names; the port keeps them.
const NAMES = ["path", "lines", "type", "items", "enum", "x-mcp-header", "additionalProperties"];
function object(depth: number): any {
	const o: any = { type: "object" };
	if (roll(6)) {
		o.properties = {};
		for (let i = 1 + roll(3); i > 0; i--) o.properties[pick(NAMES)] = schema(depth - 1);
		maybe(o, "required", () => Object.keys(o.properties).slice(0, 1 + roll(2)), 2);
	}
	maybe(o, "additionalProperties", () => pick([false, true, { type: "string" }, { anyOf: [{ type: "number" }, { type: "null" }] }]), 3);
	maybe(o, "patternProperties", () => ({ "^a": schema(0) }), 9);
	maybe(o, "minProperties", () => 1, 9);
	return o;
}
function schema(depth: number): any {
	let o: any = {};
	switch (roll(depth > 0 ? 13 : 7)) {
		case 0: return pick([true, true, false, {}]);
		case 1: o.type = pick(TYPES); break;
		case 2: o.type = [pick(TYPES), pick(TYPES), "null"].slice(0, 2 + roll(2)); maybe(o, "items", () => ({ type: "number" }), 2); maybe(o, "properties", () => ({ a: { type: "string" } }), 3); break;
		case 3: o.enum = pick([["a", "b"], ["a"], [1, 2], ["a", 1], [null, "a"], [true]]); maybe(o, "type", () => typeof o.enum[0], 2); break;
		case 4: o.const = pick(["a", 1, null, true, { a: 1 }]); maybe(o, "enum", () => ["z"], 3); break;
		case 5: o.type = "string"; maybe(o, "pattern", () => "^\\d+$", 2); maybe(o, "minLength", () => 1, 2); maybe(o, "format", () => "uri", 2); break;
		case 6: o = { [pick(["anyOf", "oneOf"])]: Array.from({ length: 1 + roll(3) }, () => (roll(2) ? { const: pick(["a", "b", 1, null]) } : { const: pick(["a", "c"]), type: "string", description: "d" })) }; break;
		case 7: case 8: o = object(depth); break;
		case 9: o.type = "array"; o.items = schema(depth - 1); maybe(o, "minItems", () => 1); maybe(o, "uniqueItems", () => true); break;
		case 10: o[pick(["anyOf", "oneOf", "allOf"])] = Array.from({ length: 1 + roll(3) }, () => (roll(3) ? schema(depth - 1) : pick([{ type: "null" }, object(depth - 1)]))); maybe(o, "type", () => "object"); maybe(o, "properties", () => ({ path: { type: "string" }, own: { type: "number" } })); maybe(o, "required", () => ["own"]); break;
		case 11: o.$ref = pick(["#/$defs/Node", "#/$defs/Leaf", "#/$defs/Missing", "https://x.test/s"]); break;
		default: o.not = schema(depth - 1); maybe(o, "type", () => "string");
	}
	maybe(o, "description", () => "Text.", 3);
	maybe(o, "title", () => "T", 8);
	maybe(o, "default", () => pick([1, "a", { enum: [1] }]), 6);
	maybe(o, "deprecated", () => true, 10);
	return o;
}
const DEFS = { Leaf: { type: "string", enum: ["x", "y"], description: "Leaf." }, Node: { type: "object", properties: { next: { $ref: "#/$defs/Node" }, leaf: { $ref: "#/$defs/Leaf", description: "Own." } }, required: ["leaf"] } };
const cases = [];
while (cases.length < 130) {
	const given: any = object(3);
	if (roll(2)) given.$defs = DEFS;
	const input = JSON.parse(JSON.stringify(given));
	cases.push({ input, google: normalizeSchemaForGoogle(input), ollama: sanitizeSchemaForOllama(input), cursor: sanitizeSchemaForCursor(input), mcp: normalizeSchemaForMCP(input) });
}
console.log(JSON.stringify(cases));
