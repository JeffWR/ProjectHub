<script>
	import { user } from '$lib/stores/auth';
	import { Shield, GitBranch } from 'lucide-svelte';
	import BranchReviews from '$lib/components/BranchReviews.svelte';
</script>

<svelte:head><title>Branches · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center-msg">
		<Shield size={40} />
		<h2>Sign in to review branches</h2>
		<p>Use the profile button (top right) to sign in.</p>
	</div>
{:else}
	<div class="page">
		<header>
			<h2><GitBranch size={22} /> Branches to review</h2>
			<p class="sub">overnight/* branches across JeffWR/ProjectHub and JeffWR/overnight-agent</p>
		</header>
		<div class="card">
			<BranchReviews />
		</div>
	</div>
{/if}

<style>
	.page {
		width: 100%;
		max-width: 1200px;
		margin: 0 auto;
		padding: 32px 40px 40px;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	header {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 0;
		font-size: 1.3rem;
	}
	.sub {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-muted);
	}
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 20px;
		backdrop-filter: blur(10px);
	}
	.center-msg {
		height: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: 4px;
		padding: 24px;
	}

	@media (max-width: 768px) {
		.page {
			padding: 20px 14px 100px;
		}
	}
</style>
