import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { pxToRem } from './scripts/px-to-rem.js';

export default defineConfig({
	plugins: [sveltekit()],
	css: { postcss: { plugins: [pxToRem()] } }
});
