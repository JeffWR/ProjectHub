<script>
	// The picture for one spoken beat of a pitch: a title card, a big number, a short
	// list, a bar chart, a screenshot or a pull quote. Never a wall of text.
	export let show = null;
	export let color = '#7c6cfc';
	export let fallback = '';
	$: s = show ?? { kind: 'title', text: fallback };
	$: max = s.kind === 'bars' ? Math.max(1, ...(s.items ?? []).map((i) => Number(i.value) || 0)) : 1;
</script>

<div class="visual {s.kind}" style="--c:{color}">
	{#if s.kind === 'stat'}
		<div class="value">{s.value}</div>
		<div class="label">{s.label ?? ''}</div>
		{#if s.delta}<div class="delta" class:down={String(s.delta).startsWith('-')}>{s.delta}</div>{/if}
	{:else if s.kind === 'list'}
		<ul>
			{#each (s.items ?? []).slice(0, 5) as item}<li>{item}</li>{/each}
		</ul>
	{:else if s.kind === 'bars'}
		<div class="bars">
			{#each (s.items ?? []).slice(0, 8) as b}
				<div class="bar">
					<div class="fill" style="height:{((Number(b.value) || 0) / max) * 100}%"></div>
					<span class="num">{b.value}{s.unit ?? ''}</span>
					<span class="lbl">{b.label}</span>
				</div>
			{/each}
		</div>
	{:else if s.kind === 'image'}
		<img src={s.url} alt={s.caption ?? 'evidence'} />
		{#if s.caption}<div class="label">{s.caption}</div>{/if}
	{:else if s.kind === 'quote'}
		<blockquote>{s.text}</blockquote>
	{:else}
		<h2>{s.text ?? fallback}</h2>
		{#if s.sub}<div class="label">{s.sub}</div>{/if}
	{/if}
</div>

<style>
	.visual {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		text-align: center;
		animation: rise 0.35s ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	h2 {
		font-size: clamp(1.6rem, 3.5vw, 2.6rem);
		margin: 0;
		max-width: 22ch;
		line-height: 1.15;
	}
	.value {
		font-size: clamp(3rem, 9vw, 6rem);
		font-weight: 800;
		color: var(--c);
		line-height: 1;
	}
	.label {
		color: var(--text-secondary);
		font-size: 1.05rem;
	}
	.delta {
		font-weight: 700;
		color: #6ee7a0;
	}
	.delta.down {
		color: #fca5a5;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		text-align: left;
	}
	li {
		font-size: 1.25rem;
		padding-left: 28px;
		position: relative;
	}
	li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.45em;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--c);
	}
	.bars {
		display: flex;
		align-items: flex-end;
		gap: 14px;
		height: 70%;
		width: min(560px, 90%);
	}
	.bar {
		flex: 1;
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		align-items: center;
		position: relative;
		padding-bottom: 22px;
	}
	.fill {
		width: 100%;
		background: var(--c);
		border-radius: 8px 8px 0 0;
		min-height: 3px;
	}
	.num {
		font-size: 0.85rem;
		font-weight: 700;
		order: -1;
		margin-bottom: 4px;
	}
	.lbl {
		position: absolute;
		bottom: 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}
	img {
		max-width: 100%;
		max-height: 85%;
		border-radius: 12px;
		box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4);
	}
	blockquote {
		font-size: clamp(1.2rem, 2.4vw, 1.7rem);
		max-width: 30ch;
		margin: 0;
		border-left: 5px solid var(--c);
		padding-left: 18px;
		text-align: left;
		line-height: 1.35;
	}
</style>
