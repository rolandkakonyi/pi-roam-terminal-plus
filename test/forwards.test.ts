import assert from "node:assert/strict";
import test from "node:test";
import { forwardAddress, loopbackPort } from "../forwarding.ts";

const owner = { port: 5173, url: "https://preview.example/", publicUrl: "https://public.example/" };

test("match the effective HTTP(S) port on loopback only", () => {
	assert.equal(loopbackPort("HTTP://LOCALHOST.:5173/app"), 5173);
	assert.equal(loopbackPort("http://127.0.0.2"), 80);
	assert.equal(loopbackPort("https://[::1]:443/"), 443);
	assert.equal(loopbackPort("https://localhost/"), 443);
	assert.equal(loopbackPort("http://localhost:0"), undefined);
});

test("reject non-loopback, deceptive or non-web sources, even with a matching port", () => {
	for (const source of [
		"https://localhost.evil:5173",
		"http://127.0.0.1.example:5173",
		"http://0.0.0.0:5173",
		"file://localhost:5173",
		"ftp://localhost:5173",
		"//localhost:5173",
		"http://[::]:5173",
		"http://user@localhost:5173",
		"http://localhost:5173@other:5173",
		"http://localhost:5173/\u202etest",
	]) {
		assert.equal(loopbackPort(source), undefined, source);
		assert.equal(forwardAddress(source, owner), undefined, source);
	}
});

test("keep the owner origin even for a protocol-relative looking path; preserve URL components", () => {
	assert.equal(
		forwardAddress("http://localhost:5173//bad.example/a%2Fb?x=1&x=2#part", owner),
		"https://preview.example//bad.example/a%2Fb?x=1&x=2#part",
	);
	assert.equal(forwardAddress("http://[::1]:5173/?#", owner), "https://preview.example/?#");
	assert.equal(forwardAddress("http://127.0.0.1:5173", owner), owner.url);
});

test("no port substitution, public fallback, downgrade, credentials or unsupported carrier URLs", () => {
	assert.equal(forwardAddress("http://localhost:3000", owner), undefined);
	for (const url of [
		null,
		"javascript:alert(1)",
		"//preview.example",
		"https://a:b@preview.example/",
		"https://preview.example/path",
		"https://preview.example/?secret=1",
		"https://preview.example/#fragment",
		"https://preview.example\\a",
		"http://preview.example",
	]) {
		assert.equal(forwardAddress("https://localhost:5173", { ...owner, url }), undefined, String(url));
	}
});
