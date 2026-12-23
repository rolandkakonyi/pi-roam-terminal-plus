import assert from "node:assert/strict";
import test from "node:test";
import { destination, repository, targetAt, urlAt, webUrl } from "../targets.ts";

test("file locations preserve display offsets in stack traces and @ references", () => {
	for (const path of ["src/app.ts", "../src/Button.tsx", "/tmp/a.rs", "C:\\work\\app.py", "./lib/路径.jsx"]) {
		const line = `🟢 at foo (@${path}:42:15).`;
		const start = line.indexOf(path);
		const end = line.indexOf(")");
		for (const offset of [start, start + 2, end - 1]) {
			assert.deepEqual(targetAt(line, offset), { start, end, target: { kind: "file", path, line: 42, column: 15 } });
		}
		assert.equal(targetAt(line, end), undefined);
	}
	assert.equal(targetAt("src/components/Button.tsx", 0)?.target.kind, "file");
	assert.deepEqual(targetAt("index.ts:9: error", 9)?.target, {
		kind: "file",
		path: "index.ts",
		line: 9,
		column: undefined,
	});
});

test("GitHub destinations require an explicit repository; qualified references take priority", () => {
	for (const [ref, route] of [
		["a1b2c3d", "commit/a1b2c3d"],
		["deadbeef", "commit/deadbeef"],
		["#1234", "issues/1234"],
	]) {
		const { target } = targetAt(`(${ref}).`, 2)!;
		assert.equal(destination(target), undefined);
		assert.equal(destination(target, "owner/project"), `https://github.com/owner/project/${route}`);
	}
	for (const [ref, route] of [
		["org/repo#43", "issues/43"],
		["org/repo@123ab45", "commit/123ab45"],
	]) {
		const { target } = targetAt(ref, 1)!;
		assert.equal(destination(target, "other/project"), `https://github.com/org/repo/${route}`);
	}
	for (const value of ["x/..", "x/.", "../x", "x/y?", "other.tld/x", "https://github.com/a/b", "owner/repo/extra"]) {
		assert.equal(repository(value), undefined);
	}
});

test("a URL wins over path, hash or GitHub-like substrings; unsafe tokens don't turn into local paths", () => {
	const url = "https://example.org/a/b.ts#1234";
	assert.equal(targetAt(url, url.length - 2)?.target.kind, "web");
	for (const invalid of [
		"https://user:pass@example.org/x.ts",
		"file:///x.ts",
		"javascript:alert",
		"src/a.ts:0",
		"src/a.ts:2:0",
		"~/app.ts",
		"//host/file.ts",
		"\\\\host\\foo.ts",
		"123456789",
		"#0",
		"127.0.0.1:65536",
		"bad\u202epath.ts",
	]) {
		assert.equal(targetAt(invalid, 2), undefined, invalid);
	}
	for (const raw of [
		"data:text/plain,x",
		"https://a\n.example",
		"https://a\\b",
		"https://user@a",
		"https:///evil",
		"https://a/\u200b",
	]) {
		assert.equal(webUrl(raw), undefined, raw);
	}
});

test("explicit bare loopback ports use HTTP, without matching deceptive hosts or other schemes", () => {
	for (const value of ["localhost:3000", "[::1]:8080", "127.0.0.1:9000/api?q=x#here"]) {
		const line = `Serving (${value}).`;
		const start = line.indexOf(value);
		assert.deepEqual(urlAt(line, start + 3), {
			url: new URL(`http://${value}`).href,
			start,
			end: start + value.length,
		});
	}
	for (const invalid of [
		"notlocalhost:3000",
		"user@localhost:3000",
		"ftp://localhost:3000",
		"localhost:3000.evil",
		"localhost:3000@evil.org",
		"host:3000",
	]) {
		assert.equal(urlAt(invalid, invalid.indexOf("3000")), undefined, invalid);
	}
});
