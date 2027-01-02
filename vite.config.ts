import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { pxToRem } from './scripts/px-to-rem.js';

// The site's own repo, from Vercel's build, so Today can list its open pull requests.
const { VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: slug } = process.env;

export default defineConfig({
	plugins: [sveltekit()],
	css: { postcss: { plugins: [pxToRem()] } },
	define: { __GITHUB_REPO__: JSON.stringify(owner && slug ? `${owner}/${slug}` : '') }
});
