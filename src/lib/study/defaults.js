// Default spec files, bundled by Vite. A new setup copies these into study_agents;
// after that the copy in the database is the one that runs (and can be edited).
const raw = import.meta.glob('./specs/*.md', { query: '?raw', import: 'default', eager: true });

export const DEFAULT_SPECS = Object.fromEntries(
	Object.entries(raw).map(([path, md]) => [
		path.split('/').pop().replace('.md', ''),
		/** @type {string} */ (md)
	])
);
