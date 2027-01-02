<script>
	// A YouTube video on the page. The link stays, for videos whose owner blocks playing elsewhere.
	import RichText from '$lib/math/RichText.svelte';
	import { embed } from '$lib/academic/blocks.js';
	import { ExternalLink } from 'lucide-svelte';
	/** { url, title, channel, timestamp, note } */
	export let video;
	$: src = embed(video.url, video.timestamp);
</script>

<figure>
	<div class="frame">
		<iframe
			{src}
			title={video.title ?? 'Video'}
			allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
			allowfullscreen
			loading="lazy"
			referrerpolicy="strict-origin-when-cross-origin"
		></iframe>
	</div>
	<figcaption>
		<span
			><RichText text={[video.title, video.channel, video.timestamp && `watch ${video.timestamp}`].filter(Boolean).join(' · ')} /></span
		>
		<a href={video.url} target="_blank" rel="noopener noreferrer">Open on YouTube <ExternalLink size={13} /></a>
	</figcaption>
</figure>

<style>
	figure {
		margin: 0;
	}
	.frame {
		aspect-ratio: 16 / 9;
		max-height: 62vh;
		width: 100%;
		border-radius: 16px;
		overflow: hidden;
		background: #000;
	}
	iframe {
		width: 100%;
		height: 100%;
		border: 0;
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 4px 16px;
		margin-top: 8px;
		font-size: 0.86rem;
		color: var(--text-secondary);
	}
	a {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: var(--info);
	}
</style>
