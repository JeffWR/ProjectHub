<script>
	// The private calendar link: made on a tap, shown once, replaced by making another.
	import { onMount } from 'svelte';
	import { addToast } from '$lib/stores/toast';
	import { ago } from '$lib/hq';
	import { newFeedLink, feedStatus } from '$lib/shield';
	/** False until supabase-shield.sql is run */
	export let ready = true;
	let feed = null;
	let link = '';
	let making = false;

	onMount(async () => {
		if (ready) feed = await feedStatus();
	});
	async function make() {
		making = true;
		try {
			link = await newFeedLink();
			feed = await feedStatus();
		} catch (e) {
			addToast(e.message, 'error');
		} finally {
			making = false;
		}
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(link);
			addToast('Link copied', 'success');
		} catch {
			addToast('Select the link and copy it by hand', 'error');
		}
	}
	$: webcal = link.replace(/^https?:/, 'webcal:');
</script>

<div class="feed">
	<p>
		Your blocks show up in your phone's calendar with an alert at the start, and each lesson is
		written out in the notes. Equations are in plain symbols there. Changes take up to an hour in
		Apple Calendar and up to a day in Google Calendar.
	</p>
	{#if !ready}
		<p>This needs supabase-shield.sql and the shield-feed function first.</p>
	{:else if link}
		<code>{link}</code>
		<div class="acts">
			<button type="button" on:click={copy}>Copy link</button>
			<a href={webcal}>Add to Apple Calendar</a>
			<a
				href="https://calendar.google.com/calendar/r/settings/addbyurl"
				target="_blank"
				rel="noreferrer">Open Google Calendar to paste it</a
			>
		</div>
		<p>
			Shown once. Anyone with this link can read your day, so keep it to yourself. Making a new one
			turns it off.
		</p>
	{:else}
		<div class="acts">
			<button type="button" on:click={make} disabled={making}
				>{feed ? 'Make a new link' : 'Make my private link'}</button
			>
			{#if feed}<span
					>{feed.last_read_at
						? `Your calendar last read it ${ago(feed.last_read_at)}.`
						: 'Your calendar has not read it yet.'} A new link turns the old one off.</span
				>{/if}
		</div>
	{/if}
</div>

<style>
	.feed {
		margin-top: 18px;
		padding: 16px 18px;
		border: 1px solid var(--border);
		border-radius: 14px;
	}
	p {
		margin: 0 0 12px;
		max-width: 78ch;
		font-size: 0.86rem;
		color: var(--text-secondary);
	}
	p:last-child {
		margin: 12px 0 0;
	}
	code {
		display: block;
		margin-bottom: 12px;
		font-size: 0.8rem;
		overflow-wrap: anywhere;
		user-select: all;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 16px;
	}
	button,
	a {
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		padding: 8px 16px;
		background: none;
		font: inherit;
		font-size: 0.84rem;
		font-weight: 600;
		color: var(--text-primary);
		text-decoration: none;
		cursor: pointer;
	}
	span {
		font-size: 0.82rem;
		color: var(--text-muted);
	}
</style>
