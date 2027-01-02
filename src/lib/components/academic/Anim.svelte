<script>
	// The topic's own animation, as part of the page.
	import { loadAnimations } from '$lib/study/viz/animations.js';
	import AnimationPlayer from '$lib/components/study/AnimationPlayer.svelte';
	export let id;
</script>

<div class="box">
	{#await loadAnimations()}
		<p>Loading the animation…</p>
	{:then lib}
		<AnimationPlayer {lib} {id} bare />
	{:catch}
		<p>The animation didn't load. Check your connection and reload the page.</p>
	{/await}
</div>

<style>
	.box {
		position: relative;
		height: min(62vh, 500px);
		min-height: 360px;
		border-radius: 16px;
		overflow: hidden;
		background: #06080b;
		color: #a9b6c2;
	}
	p {
		padding: 20px;
		margin: 0;
	}
</style>
