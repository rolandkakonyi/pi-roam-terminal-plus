import assert from "node:assert/strict";
import test from "node:test";
import { urlAt } from "../links.ts";

test("only the URL under the pointer is active", () => {
	const line = "first https://example.org/a then http://localhost:3000/path?q=1#here";
	assert.equal(urlAt(line, 0), undefined);
	assert.equal(urlAt(line, 6)?.url, "https://example.org/a");
	assert.equal(urlAt(line, line.indexOf(" then")), undefined);
	assert.equal(urlAt(line, line.length - 1)?.url, "http://localhost:3000/path?q=1#here");
});

test("preserve balanced parentheses and IPv6 brackets, excluding prose punctuation", () => {
	const line = "(https://example.org/a(b)).";
	assert.equal(urlAt(line, 5)?.url, "https://example.org/a(b)");
	assert.equal(urlAt(line, line.length - 2), undefined);
	assert.equal(urlAt("http://[::1]:8080/", 8)?.url, "http://[::1]:8080/");
});

test("ignore non-web schemes, credentials, malformed hosts and directional overrides", () => {
	for (const value of ["file:///tmp/test", "javascript:void(0)", "https://user@example.org", "https://[", "https://example.org/\u202etest"]) {
		assert.equal(urlAt(value, 3), undefined, value);
	}
});

test("underline only the hovered occurrence, using displayed rather than normalized offsets", () => {
	const raw = "https://example.org";
	const line = `🟢 ${raw} (${raw}).`;
	const start = line.lastIndexOf(raw);
	assert.deepEqual(urlAt(line, start), { url: `${raw}/`, start, end: start + raw.length });
	assert.equal(urlAt(line, start + raw.length), undefined);
});
