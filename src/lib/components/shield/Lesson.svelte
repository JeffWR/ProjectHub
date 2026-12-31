<script>
	// A whole lesson on the page: why, video, explanation, worked problems, traps, check.
	// `only` shows one step of it (the ids from lessonSteps); null shows everything.
	import RichText from '$lib/math/RichText.svelte';
	import QA from './QA.svelte';
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	import { CirclePlay, Sparkles, BookOpen, ExternalLink } from 'lucide-svelte';

	/** from toLesson() */
	export let lesson;
	export let only = null;
	export let columns = false;
	loadTypeset();
	$: md = (s) => renderMarkdown(s ?? '', $typeset);
	$: on = (id) => !only || only === id;
	let more = false;
</script>

<div class="lesson" class:columns>
	{#if on('why')}
		<section>
			{#if lesson.solves}<div class="md lead">{@html md(lesson.solves)}</div>{/if}
			{#if lesson.video || lesson.visual || lesson.reading}
				<div class="res">
					{#if lesson.video}
						<a href={lesson.video.url} target="_blank" rel="noopener noreferrer">
							<CirclePlay size={18} />
							<span
								><strong><RichText text={lesson.video.title ?? 'Intro video'} /></strong><small
									><RichText
										text={[
											lesson.video.channel,
											lesson.video.timestamp && `watch ${lesson.video.timestamp}`
										]
											.filter(Boolean)
											.join(' · ') || 'Video'}
									/></small
								></span
							>
							<ExternalLink size={14} />
						</a>
					{/if}
					{#if lesson.visual}
						<a href={lesson.visual.url} target="_blank" rel="noopener noreferrer">
							<Sparkles size={18} />
							<span
								><strong><RichText text={lesson.visual.name} /></strong><small>Interactive</small
								></span
							>
							<ExternalLink size={14} />
						</a>
					{/if}
					{#if lesson.reading}
						<div class="read">
							<BookOpen size={18} />
							<div class="md">{@html md(lesson.reading)}</div>
						</div>
					{/if}
				</div>
			{/if}
		</section>
	{/if}
	{#if on('learn') && lesson.sections.length}
		<section>
			{#each lesson.sections as s (s.heading)}
				<h4><RichText text={s.heading} /></h4>
				<div class="md">{@html md(s.md)}</div>
			{/each}
		</section>
	{/if}
	{#if on('work') && lesson.problems.length}
		<section>
			<h4>Work these</h4>
			{#each lesson.problems as p, i (i)}<QA q={p.q} a={p.a} n={i + 1} />{/each}
			{#if lesson.extra.length}
				<button type="button" class="more" aria-expanded={more} on:click={() => (more = !more)}
					>{more
						? 'Hide extra practice'
						: `${lesson.extra.length} more to practice, optional`}</button
				>
				{#if more}{#each lesson.extra as p, i (i)}<QA
							q={p.q}
							a={p.a}
							n={lesson.problems.length + i + 1}
						/>{/each}{/if}
			{/if}
		</section>
	{/if}
	{#if on('traps') && lesson.traps}
		<section>
			<h4>Common traps</h4>
			<div class="md">{@html md(lesson.traps)}</div>
		</section>
	{/if}
	{#if on('check') && lesson.check.length}
		<section>
			<h4>Check yourself</h4>
			{#if lesson.check.some((p) => !p.a)}<p class="hint">
					Your notes have no written answers for some of these. Say it out loud, then check the
					explanation.
				</p>{/if}
			{#each lesson.check as p, i (i)}<QA q={p.q} a={p.a} n={i + 1} />{/each}
		</section>
	{/if}
</div>

<style>
	.lesson {
		display: flex;
		flex-direction: column;
		gap: 22px;
		font-size: 0.95rem;
		line-height: 1.6;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}
	section {
		min-width: 0;
	}
	/* two reading columns on a wide screen */
	.columns {
		display: block;
		columns: 2;
		column-gap: 44px;
		column-rule: 1px solid var(--border);
	}
	.columns section {
		margin-bottom: 22px;
	}
	.columns h4 {
		break-after: avoid;
	}
	.lead {
		font-size: 1.06rem;
		color: var(--text-primary);
	}
	h4 {
		margin: 18px 0 6px;
		font-size: 1rem;
		color: var(--text-primary);
	}
	section > h4:first-child {
		margin-top: 0;
	}
	.res {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 12px;
	}
	.res a,
	.read {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 12px;
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--input-bg);
		color: var(--text-primary);
		text-decoration: none;
		break-inside: avoid;
	}
	.read {
		align-items: flex-start;
		font-size: 0.86rem;
	}
	.res a:hover {
		border-color: var(--border-strong);
	}
	.res a span {
		flex: 1;
		min-width: 0;
	}
	.res strong {
		display: block;
		font-size: 0.88rem;
	}
	.res small {
		color: var(--text-muted);
	}
	.res :global(svg) {
		flex-shrink: 0;
		color: var(--text-muted);
	}
	.read .md {
		min-width: 0;
	}
	.hint {
		margin: 0;
		font-size: 0.82rem;
		color: var(--text-muted);
	}
	.more {
		border: 0;
		background: none;
		padding: 8px 0;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
	}
	.more:hover {
		color: var(--text-primary);
	}
	/* rendered notes */
	.lesson :global(.md p) {
		margin: 0 0 10px;
	}
	.lesson :global(.md > :last-child) {
		margin-bottom: 0;
	}
	.lesson :global(.md ul),
	.lesson :global(.md ol) {
		margin: 0 0 10px;
		padding-left: 20px;
	}
	.lesson :global(.md li) {
		margin-bottom: 4px;
	}
	.lesson :global(.md strong) {
		color: var(--text-primary);
	}
	.lesson :global(.md pre) {
		overflow-x: auto;
		padding: 12px 14px;
		border-radius: 12px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		font-size: 0.82rem;
		line-height: 1.5;
	}
	.lesson :global(.md code) {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.88em;
	}
	.lesson :global(.md .table) {
		overflow-x: auto;
		margin-bottom: 10px;
	}
	.lesson :global(.md table) {
		border-collapse: collapse;
		font-size: 0.86rem;
	}
	.lesson :global(.md th),
	.lesson :global(.md td) {
		padding: 6px 10px;
		border-bottom: 1px solid var(--border);
		text-align: left;
	}
	.lesson :global(.md .math-block) {
		overflow-x: auto;
		overflow-y: hidden;
		padding: 4px 0;
		margin-bottom: 10px;
	}
	.lesson :global(.md h5),
	.lesson :global(.md h6) {
		margin: 12px 0 4px;
		font-size: 0.9rem;
		color: var(--text-primary);
	}
	.lesson :global(.md a) {
		color: var(--info);
	}
	@media (max-width: 1100px) {
		.columns {
			columns: 1;
		}
	}
</style>
