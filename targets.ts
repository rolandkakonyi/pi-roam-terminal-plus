// Positions are offsets into the displayed (soft-wrap joined) text, never the
// URL after browser normalization, which may have a different length.
export type Target =
	| { kind: "web"; url: string; hidden?: boolean }
	| { kind: "file"; path: string; line?: number; column?: number }
	| { kind: "github"; repo?: string; section: "commit" | "issues"; id: string };
export type Match = { start: number; end: number; target: Target };

const unsafe = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;

export function webUrl(raw: string): string | undefined {
	if (!/^https?:\/\/[^/]/i.test(raw) || /[\s\\]/u.test(raw) || unsafe.test(raw)) return;
	const url = URL.parse(raw);
	if (url && !url.username && !url.password) return url.href;
}

export function urlAt(line: string, offset: number) {
	// Allow a missing scheme only for explicit loopback ports. Don't match
	// inside a longer host, a non-web URI or a userinfo field.
	const urls =
		/\bhttps?:\/\/[^\s<>"'`]+|(?<![\w@./:\\-])(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]):\d+(?=[/?#\s<>"'`),;!\]}]|\.(?:\s|$)|$)(?:[/?#][^\s<>"'`]*)?/gi;
	for (const match of line.matchAll(urls)) {
		if (match.index > offset) break;
		if (offset >= match.index + match[0].length) continue;
		let raw = match[0].replace(/[.,;:!?]+$/, "");
		for (const [left, right] of [
			["(", ")"],
			["[", "]"],
			["{", "}"],
		]) {
			if (raw.endsWith(right) && raw.split(right).length > raw.split(left).length) raw = raw.slice(0, -1);
		}
		if (offset >= match.index + raw.length) return;
		const url = webUrl(/^https?:/i.test(raw) ? raw : `http://${raw}`);
		if (url) return { url, start: match.index, end: match.index + raw.length };
	}
}

export function repository(value: string) {
	const repo = value.trim();
	return /^[\w-]{1,39}\/[\w.-]{1,100}$/.test(repo) && !/\/\.{1,2}$/.test(repo) ? repo : undefined;
}

export function destination(target: Target, project?: string): string | undefined {
	if (target.kind === "web") return target.url;
	if (target.kind !== "github") return;
	const repo = repository(target.repo ?? project ?? "");
	if (repo) return `https://github.com/${repo}/${target.section}/${target.id}`;
}

function github(raw: string): Target | undefined {
	const issue = /^(?:([\w.-]+\/[\w.-]+))?#([1-9]\d{0,14})$/.exec(raw);
	if (issue && (!issue[1] || repository(issue[1]))) {
		return { kind: "github", repo: issue[1], section: "issues", id: issue[2] };
	}
	const commit = /^(?:([\w.-]+\/[\w.-]+)@)?([0-9a-f]{7,40})$/i.exec(raw);
	if (!commit || (commit[1] && !repository(commit[1]))) return;
	// Avoid decimal IDs masquerading as abbreviated hashes.
	if (!commit[1] && commit[2].length < 40 && !/[a-f]/i.test(raw)) return;
	return { kind: "github", repo: commit[1], section: "commit", id: commit[2] };
}

function file(raw: string): Target | undefined {
	const suffix = /:([1-9]\d{0,7})(?::([1-9]\d{0,7}))?$/.exec(raw);
	const path = suffix ? raw.slice(0, suffix.index) : raw;
	// Only local filesystem spellings. Don't re-interpret arbitrary URI schemes,
	// UNC hosts, bare domains, version numbers or the tail of an invalid URL.
	const rest = path.replace(/^[a-z]:(?=[\\/])/i, "");
	if (/^(?:[\\/]{2}|~)/.test(rest) || /[:?#*|=]/.test(rest) || unsafe.test(path)) return;
	const name = rest.split(/[\\/]/).at(-1);
	if (!name || name === "." || name === "..") return;
	const known =
		/^(?:Dockerfile|Makefile|README|LICENSE|\.gitignore)$|\.(?:[cm]?[jt]sx?|py|go|rs|java|cpp|cc|c|h|hpp|swift|rb|sh|zsh|json|ya?ml|toml|css|scss|html|vue|svelte|md|txt|log|sql|xml|kt|php|exs?|cs|dart)$/i;
	if (!known.test(name) && !(name !== rest && (suffix || /\.\w{1,12}$/.test(name)))) return;
	return {
		kind: "file",
		path,
		line: suffix ? Number(suffix[1]) : undefined,
		column: suffix?.[2] ? Number(suffix[2]) : undefined,
	};
}

export function targetAt(line: string, offset: number): Match | undefined {
	const web = urlAt(line, offset);
	if (web) return { start: web.start, end: web.end, target: { kind: "web", url: web.url } };
	for (const match of line.matchAll(/[^\s<>"'`()\[\]{},;]+/gu)) {
		if (match.index > offset) break;
		if (offset >= match.index + match[0].length) continue;
		const token = match[0].replace(/[.:!?]+$/, "");
		if (!token || token.length > 4096 || token.includes("://")) return;
		const prefix = line.slice(0, match.index).split(/\s/u).at(-1);
		if (prefix?.includes("://")) return;
		const git = github(token);
		const start = match.index + (!git && token.startsWith("@") ? 1 : 0);
		const end = match.index + token.length;
		if (offset < start || offset >= end) return;
		const target = git ?? file(line.slice(start, end));
		if (target) return { start, end, target };
	}
}
