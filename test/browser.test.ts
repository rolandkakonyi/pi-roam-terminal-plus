import assert from "node:assert/strict";
import test from "node:test";
import type { SessionId, ViewId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { Route } from "@earendil-works/pi-roam/v1/web/kit";
import { browserFocused } from "../browser.ts";

const session = "session-a" as SessionId;
const conversation = "1" as ConversationKey;
const part = "rolandkakonyi.browser.pane";
const route = {
	kind: "target",
	path: [session],
	target: { kind: "workspace", workspace: session },
	face: { kind: "app", app: "pi.coding.app" as ViewId },
	piece: ["~side", part, conversation],
	stray: false,
} satisfies Route;

test("Browser navigation is bound to the exact session and conversation", () => {
	assert.equal(browserFocused(route, session, conversation), true);
	assert.equal(browserFocused(route, "session-b" as SessionId, conversation), false);
	assert.equal(browserFocused(route, session, "2" as ConversationKey), false);
});

test("a mounted Browser is not enough: reject other views and ambiguous routes", () => {
	for (const piece of [[], ["~side", part], ["~side", "pi.terminals.pane", conversation], [...route.piece, "extra"]]) {
		assert.equal(browserFocused({ ...route, piece }, session, conversation), false);
	}
	assert.equal(browserFocused({ ...route, face: { kind: "none" } }, session, conversation), false);
	assert.equal(browserFocused({ kind: "unknown" }, session, conversation), false);
});
