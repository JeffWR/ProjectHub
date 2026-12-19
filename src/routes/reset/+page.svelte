<script>
	// Password reset landing page. The email link from "Forgot password?" opens this
	// page with a recovery session; the user picks a new password here.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { supabase } from '$lib/supabase';
	import { addToast } from '$lib/stores/toast';
	import { KeyRound, Loader2 } from 'lucide-svelte';

	let ready = false;
	let password = '';
	let confirm = '';
	let saving = false;

	onMount(() => {
		const { data } = supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) ready = true;
		});
		supabase.auth.getSession().then(({ data: { session } }) => {
			if (session) ready = true;
		});
		return () => data.subscription.unsubscribe();
	});

	async function save() {
		if (password.length < 8) return addToast('Use at least 8 characters', 'error');
		if (password !== confirm) return addToast("The two passwords don't match", 'error');
		saving = true;
		const { error } = await supabase.auth.updateUser({ password });
		saving = false;
		if (error) return addToast(error.message, 'error');
		addToast('Password updated. You are signed in.', 'success');
		goto('/tasks');
	}
</script>

<svelte:head><title>Reset password · ProjectHub</title></svelte:head>

<div class="reset">
	<div class="card">
		<KeyRound size={36} />
		<h2>Choose a new password</h2>
		{#if ready}
			<input type="password" placeholder="New password (8+ characters)" bind:value={password} />
			<input
				type="password"
				placeholder="Type it again"
				bind:value={confirm}
				on:keydown={(e) => e.key === 'Enter' && save()}
			/>
			<button class="btn-primary" on:click={save} disabled={saving}>
				{#if saving}<Loader2 size={18} />{:else}Save password{/if}
			</button>
		{:else}
			<p class="muted">
				Open this page from the link in your reset email. If the link expired, use "Forgot
				password?" in the sign-in window to get a new one.
			</p>
		{/if}
	</div>
</div>

<style>
	.reset {
		display: flex;
		justify-content: center;
		padding: 60px 16px;
	}
	.card {
		width: 100%;
		max-width: 400px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 32px;
		border-radius: 24px;
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
		text-align: center;
	}
	h2 {
		margin: 0;
	}
	input {
		width: 100%;
		box-sizing: border-box;
		padding: 12px 14px;
		border-radius: 12px;
		border: 1px solid var(--border-strong);
		background: var(--surface);
		color: var(--text-primary);
		font-size: 1rem;
	}
	.btn-primary {
		width: 100%;
		padding: 12px;
		border: none;
		border-radius: 12px;
		background: var(--color-primary);
		color: white;
		font-weight: 700;
		cursor: pointer;
	}
	.muted {
		color: var(--text-muted);
	}
</style>
