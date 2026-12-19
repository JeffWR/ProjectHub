<script>
	// A manager's face: a simple drawn character in the department's colour, with its
	// department icon as a badge. The mouth moves while the manager is speaking.
	import { Bike, Megaphone, GraduationCap, Hammer, Briefcase, Waves, BookOpen, Camera } from 'lucide-svelte';
	export let dept;
	export let speaking = false;
	export let size = 96;
	const ICONS = { bike: Bike, megaphone: Megaphone, 'graduation-cap': GraduationCap, hammer: Hammer, waves: Waves, book: BookOpen, camera: Camera };
	$: Icon = ICONS[dept?.icon] ?? Briefcase;
	$: color = dept?.color || '#7c6cfc';
</script>

<div class="avatar" class:speaking style="--c:{color}; width:{size}px; height:{size}px" title="{dept?.manager} · {dept?.title}">
	<svg viewBox="0 0 100 100" aria-hidden="true">
		<circle cx="50" cy="50" r="47" fill="var(--c)" opacity="0.18" />
		<circle cx="50" cy="50" r="47" fill="none" stroke="var(--c)" stroke-width="3" />
		<circle cx="50" cy="46" r="26" fill="var(--c)" />
		<path d="M18 92 Q50 64 82 92" fill="var(--c)" opacity="0.85" />
		<circle cx="41" cy="42" r="3.2" fill="#111" />
		<circle cx="59" cy="42" r="3.2" fill="#111" />
		<ellipse class="mouth" cx="50" cy="56" rx="7" ry="2.2" fill="#111" />
	</svg>
	<span class="badge"><svelte:component this={Icon} size={Math.round(size / 5)} /></span>
</div>

<style>
	.avatar {
		position: relative;
		flex: none;
	}
	svg {
		width: 100%;
		height: 100%;
	}
	.mouth {
		transform-origin: 50px 56px;
		transition: transform 0.08s;
	}
	.speaking .mouth {
		animation: talk 0.28s infinite alternate ease-in-out;
	}
	.speaking svg {
		filter: drop-shadow(0 0 10px var(--c));
	}
	@keyframes talk {
		from {
			transform: scaleY(1);
		}
		to {
			transform: scaleY(2.6);
		}
	}
	.badge {
		position: absolute;
		right: -2px;
		bottom: -2px;
		background: var(--c);
		color: #111;
		border-radius: 50%;
		padding: 5px;
		display: grid;
		place-items: center;
		box-shadow: 0 0 0 3px var(--surface-modal, #111);
	}
</style>
