<script>
	// What a floor item delivers, ready to use: the role to apply to with what to say, the
	// skills problems, or the session.
	import RichText from '$lib/math/RichText.svelte';
	import QA from './QA.svelte';
	import { toLesson } from '$lib/shield/lesson.js';
	export let item;
	/** notes by lesson key, from the store's ctx */
	export let contents = {};
	$: drill = item.from
		? (() => {
				const l = toLesson({
					node_key: item.from.key,
					title: item.from.title,
					content: contents[item.from.key] ?? {}
				});
				// the last ones: today's lesson already shows the first
				return [...l.problems, ...l.extra].slice(-2);
			})()
		: [];
</script>

{#if item.ref === 'apply' && item.app}
	<div class="fd">
		{#if item.app.fit}<p><RichText text={item.app.fit} /></p>{/if}
		{#if item.app.say?.length}
			<h5>What to mention</h5>
			<ul>
				{#each item.app.say as s (s)}<li><RichText text={s} /></li>{/each}
			</ul>
		{/if}
		{#if item.app.note}<p class="muted"><RichText text={item.app.note} /></p>{/if}
		{#if item.app.url}<a class="go" href={item.app.url} target="_blank" rel="noopener noreferrer"
				>Open posting</a
			>{/if}
	</div>
{:else if item.ref === 'skills' && drill.length}
	<div class="fd">
		{#each drill as p, i (i)}<QA q={p.q} a={p.a} n={i + 1} />{/each}
	</div>
{:else}
	<div class="fd">
		<p><RichText text={item.detail} /></p>
		{#if item.href}<a class="go" href={item.href}
				>Open {item.ref === 'train' ? 'Training' : item.ref === 'skills' ? 'Study' : 'Career'}</a
			>{/if}
	</div>
{/if}

<style>
	.fd {
		font-size: 0.9rem;
		line-height: 1.55;
		color: var(--text-secondary);
	}
	p {
		margin: 0 0 10px;
	}
	h5 {
		margin: 0 0 4px;
		font-size: 0.82rem;
		color: var(--text-primary);
	}
	ul {
		margin: 0 0 10px;
		padding-left: 18px;
	}
	.muted {
		color: var(--text-muted);
		font-size: 0.82rem;
	}
	.go {
		display: inline-block;
		padding: 7px 14px;
		border-radius: 999px;
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
		text-decoration: none;
		font-size: 0.82rem;
		font-weight: 600;
	}
	.go:hover {
		background: var(--surface-hover);
	}
</style>
