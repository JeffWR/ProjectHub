// GitHub public REST API helper — no auth token, 10-min localStorage cache.
// Returns rate-limit info gracefully rather than crashing.

const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

function parseRepo(repoUrl) {
	if (!repoUrl) return null;
	const m = repoUrl.match(/github\.com[:/]([^/]+)\/([^/.?#]+)/);
	if (!m) return null;
	return { owner: m[1], repo: m[2].replace(/\.git$/, '') };
}

function cacheKey(owner, repo) {
	return `gh_cache_${owner}_${repo}`;
}

function readCache(owner, repo) {
	try {
		const raw = localStorage.getItem(cacheKey(owner, repo));
		if (!raw) return null;
		const { data, ts } = JSON.parse(raw);
		if (Date.now() - ts > CACHE_TTL) return null;
		return data;
	} catch {
		return null;
	}
}

function writeCache(owner, repo, data) {
	try {
		localStorage.setItem(cacheKey(owner, repo), JSON.stringify({ data, ts: Date.now() }));
	} catch {}
}

async function ghFetch(path) {
	const res = await fetch(`https://api.github.com${path}`, {
		headers: { Accept: 'application/vnd.github.v3+json' }
	});
	if (res.status === 403 || res.status === 429) {
		const remaining = res.headers.get('X-RateLimit-Remaining');
		if (remaining === '0' || res.status === 429) return { rateLimited: true };
	}
	if (!res.ok) throw new Error(`GitHub ${res.status}`);
	return { ok: true, data: await res.json() };
}

export async function fetchRepoActivity(repoUrl) {
	const parsed = parseRepo(repoUrl);
	if (!parsed) return { error: 'Not a GitHub URL' };
	const { owner, repo } = parsed;

	const cached = readCache(owner, repo);
	if (cached) return cached;

	try {
		const [commitsRes, prsRes, branchesRes] = await Promise.all([
			ghFetch(`/repos/${owner}/${repo}/commits?per_page=5`),
			ghFetch(`/repos/${owner}/${repo}/pulls?state=open&per_page=20`),
			ghFetch(`/repos/${owner}/${repo}/branches?per_page=100`)
		]);

		if (commitsRes.rateLimited || prsRes.rateLimited || branchesRes.rateLimited) {
			return { rateLimited: true };
		}

		const commits = commitsRes.data.map((c) => ({
			sha: c.sha.slice(0, 7),
			message: c.commit.message.split('\n')[0].slice(0, 72),
			author: c.commit.author.name,
			date: c.commit.author.date,
			url: c.html_url
		}));

		const prs = prsRes.data.map((p) => ({
			number: p.number,
			title: p.title.slice(0, 72),
			url: p.html_url,
			author: p.user.login,
			date: p.created_at,
			branch: p.head.ref
		}));

		const overnightBranches = branchesRes.data
			.filter((b) => b.name.startsWith('overnight/'))
			.map((b) => ({
				name: b.name,
				sha: b.commit.sha.slice(0, 7),
				url: `https://github.com/${owner}/${repo}/tree/${b.name}`
			}))
			.slice(0, 20);

		const result = { commits, prs, overnightBranches };
		writeCache(owner, repo, result);
		return result;
	} catch (e) {
		return { error: e.message };
	}
}
