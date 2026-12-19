<script>
	// Strava sends the browser here after "Authorize" (redirect_uri, on project-hubs.com
	// because that is the app's Authorization Callback Domain). We hand the one-time
	// code to the strava-sync edge function, which stores the token and does the first sync.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { user } from '$lib/stores/auth';
	import { finishStravaConnect } from '$lib/training';

	let msg = 'Connecting Strava…';
	let failed = false;
	let started = false;

	async function finish() {
		const q = $page.url.searchParams;
		if (q.get('error')) {
			failed = true;
			msg = 'Strava was not connected (you pressed Cancel).';
			return;
		}
		try {
			const n = await finishStravaConnect(q.get('code'), q.get('state'));
			msg = `Strava connected. Imported ${n} workouts.`;
			setTimeout(() => goto('/training'), 1500);
		} catch (e) {
			failed = true;
			msg = e.message;
		}
	}

	onMount(() => {
		// wait for the signed-in session to load, then finish once
		return user.subscribe((u) => {
			if (u && !started) {
				started = true;
				finish();
			}
		});
	});
</script>

<svelte:head><title>Connecting Strava · ProjectHub</title></svelte:head>

<div class="box">
	<p class:failed>{msg}</p>
	{#if failed}<a href="/training">Back to Training</a>{/if}
</div>

<style>
	.box {
		max-width: 420px;
		margin: 120px auto;
		text-align: center;
		color: var(--text-secondary);
	}
	.failed {
		color: var(--danger);
	}
	a {
		color: var(--color-primary);
	}
</style>
