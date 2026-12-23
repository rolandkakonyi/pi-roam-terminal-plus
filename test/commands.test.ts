import assert from "node:assert/strict";
import test from "node:test";
import { isCommand, sameTarget } from "../commands.ts";

test("allow a printable selection, retaining shell syntax and whitespace for review", () => {
	for (const text of ['  echo "$PWD" | sort -u ', "git status --short", "a".repeat(512)]) {
		assert.ok(isCommand(text));
	}
});

test("reject rather than trim or rewrite unsafe or ambiguous paste text", () => {
	for (const text of [
		"",
		"   ",
		"a".repeat(513),
		"ls\n",
		"ls\r",
		"ls\r\nwhoami",
		"ls\t",
		"ls\x00",
		"ls\x7f",
		"ls\x1b[201~",
		"ls\x9b",
		"ls\u202e",
		"ls\u200b",
		"ls\u2028",
		"ls\u00a0",
	]) {
		assert.equal(isCommand(text), false, JSON.stringify(text));
	}
});

test("confirmation cannot follow a terminal, input, machine or session switch", () => {
	const target = { input: {} as HTMLTextAreaElement, id: "one", sessionId: "A", where: "Local", name: "shell" };
	assert.ok(sameTarget(target, { ...target }));
	assert.equal(sameTarget(target, undefined), false);
	for (const change of [
		{ id: "two" },
		{ sessionId: "B" },
		{ where: "Remote" },
		{ name: "server" },
		{ input: {} as HTMLTextAreaElement },
	]) {
		assert.equal(sameTarget(target, { ...target, ...change }), false);
	}
});
