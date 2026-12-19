<script>
	// In-page date picker (month grid) used instead of <input type="date">.
	// value is 'YYYY-MM-DD' or '' / null.
	import { float } from './float.js';
	import { createEventDispatcher } from 'svelte';
	import { Calendar, ChevronLeft, ChevronRight } from 'lucide-svelte';
	export let value = '';
	export let placeholder = 'Pick a date';
	export let label = '';
	export let size = 'md';
	export let clearable = true;
	const dispatch = createEventDispatcher();
	let open = false;
	let root;
	let menuEl;
	let trig;
	const pad = (n) => String(n).padStart(2, '0');
	const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
	const parse = (s) => (s ? new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : null);
	$: sel = parse(value);
	let view = new Date();
	$: monthLabel = view.toLocaleDateString([], { month: 'long', year: 'numeric' });
	$: days = grid(view);
	const today = toStr(new Date());
	const weekdays = Array.from({ length: 7 }, (_, i) =>
		new Date(2024, 0, 7 + i).toLocaleDateString([], { weekday: 'narrow' })
	);
	function grid(v) {
		const first = new Date(v.getFullYear(), v.getMonth(), 1);
		const start = new Date(first);
		start.setDate(1 - first.getDay());
		return Array.from({ length: 42 }, (_, i) => {
			const d = new Date(start);
			d.setDate(start.getDate() + i);
			return { s: toStr(d), n: d.getDate(), out: d.getMonth() !== v.getMonth() };
		});
	}
	function toggle() {
		open = !open;
		if (open) view = sel ? new Date(sel) : new Date();
	}
	function move(m) {
		view = new Date(view.getFullYear(), view.getMonth() + m, 1);
	}
	function pick(s) {
		open = false;
		if (s !== value) {
			value = s;
			dispatch('change', s);
		}
	}
	function outside(e) {
		if (open && root && !root.contains(e.target) && !menuEl?.contains(e.target)) open = false;
	}
	$: shown = sel
		? sel.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
		: '';
</script>

<svelte:window on:pointerdown={outside} on:keydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="df {size}" class:open bind:this={root}>
	<button bind:this={trig} type="button" class="trigger" aria-haspopup="dialog" aria-expanded={open} aria-label={label || undefined} on:click={toggle}>
		<Calendar size={15} />
		<span class:ph={!shown}>{shown || placeholder}</span>
	</button>
	{#if open}
		<div class="pop" bind:this={menuEl} use:float={trig} role="dialog" aria-label={label || 'Choose a date'}>
			<div class="head">
				<button type="button" class="nav" aria-label="Previous month" on:click={() => move(-1)}><ChevronLeft size={16} /></button>
				<strong>{monthLabel}</strong>
				<button type="button" class="nav" aria-label="Next month" on:click={() => move(1)}><ChevronRight size={16} /></button>
			</div>
			<div class="grid">
				{#each weekdays as w}<span class="wd">{w}</span>{/each}
				{#each days as d (d.s)}
					<button type="button" class="day" class:out={d.out} class:today={d.s === today} class:on={d.s === value} on:click={() => pick(d.s)}>{d.n}</button>
				{/each}
			</div>
			<div class="foot">
				<button type="button" class="link" on:click={() => pick(today)}>Today</button>
				{#if clearable && value}<button type="button" class="link" on:click={() => pick('')}>Clear</button>{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.df {
		position: relative;
		min-width: 0;
	}
	.trigger {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 8px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: var(--radius-md, 12px);
		padding: 10px 12px;
		font: inherit;
		font-size: 0.88rem;
		cursor: pointer;
		text-align: left;
		box-sizing: border-box;
		white-space: nowrap;
	}
	.sm .trigger {
		padding: 6px 10px;
		font-size: 0.8rem;
		border-radius: var(--radius-sm, 8px);
	}
	.trigger :global(svg) {
		color: var(--text-muted);
		flex-shrink: 0;
	}
	.open .trigger,
	.trigger:hover {
		border-color: var(--border-strong);
	}
	.ph {
		color: var(--text-muted);
	}
	.pop {
		width: 260px;
		padding: 10px;
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md, 12px);
		box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 6px;
		font-size: 0.88rem;
	}
	.nav {
		width: 28px;
		height: 28px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		border: none;
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 0;
	}
	.nav:hover {
		background: var(--surface-hover);
		color: var(--text-primary);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 2px;
	}
	.wd {
		text-align: center;
		font-size: 0.7rem;
		color: var(--text-muted);
		padding: 4px 0;
	}
	.day {
		aspect-ratio: 1;
		border: none;
		border-radius: 8px;
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		padding: 0;
	}
	.day.out {
		color: var(--text-faint);
	}
	.day:hover {
		background: var(--surface-hover);
	}
	.day.today {
		box-shadow: inset 0 0 0 1px var(--border-strong);
	}
	.day.on {
		background: var(--color-primary);
		color: var(--on-primary);
		font-weight: 600;
	}
	.foot {
		display: flex;
		justify-content: space-between;
		margin-top: 6px;
	}
	.link {
		border: none;
		background: none;
		color: var(--color-primary);
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		padding: 4px;
	}
</style>
