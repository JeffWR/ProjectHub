// Open pull requests on the site's own GitHub repo, for the agents card on Today. The repo is
// public, so GitHub's API answers without a key. The repo name comes from Vercel's build
// (VERCEL_GIT_REPO_OWNER/SLUG) or VITE_GITHUB_REPO, so nothing is typed in by hand.
/* global __GITHUB_REPO__ */
const REPO =
	import.meta.env?.VITE_GITHUB_REPO ||
	(typeof __GITHUB_REPO__ !== 'undefined' ? __GITHUB_REPO__ : '') ||
	'';
const KEY = 'ph:prs';
const FRESH = 10 * 60e3; // GitHub allows 60 unsigned calls an hour, so reuse a recent answer

export const repo = REPO;

/** Keep what Today shows of a pull request. */
export function slim(p) {
	return {
		number: p.number,
		title: p.title,
		url: p.html_url,
		draft: !!p.draft,
		created: p.created_at,
		updated: p.updated_at,
		branch: p.head?.ref ?? '',
		labels: (p.labels ?? []).map((l) => l.name)
	};
}

/** The last list this tab saw, so the card fills before GitHub answers. */
export function cachedPRs() {
	try {
		const hit = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		return hit && hit.repo === REPO ? hit.list : [];
	} catch {
		return [];
	}
}

/** Open PRs, newest first. [] when there is no repo; throws when GitHub can't be reached. */
export async function loadPRs({ force = false } = {}) {
	if (!REPO) return [];
	try {
		const hit = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		if (!force && hit && hit.repo === REPO && Date.now() - hit.at < FRESH) return hit.list;
	} catch {
		/* no storage: just fetch */
	}
	const res = await fetch(`https://api.github.com/repos/${REPO}/pulls?state=open&per_page=30`, {
		headers: { Accept: 'application/vnd.github+json' }
	});
	if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
	const list = (await res.json()).map(slim);
	try {
		sessionStorage.setItem(KEY, JSON.stringify({ repo: REPO, at: Date.now(), list }));
	} catch {
		/* full or blocked: fine */
	}
	return list;
}

/** A PR waiting since before today counts as a review due today. */
export const dueToday = (p, date, timeZone, zoned) =>
	!p.draft && zoned(new Date(p.created), timeZone).date < date;
