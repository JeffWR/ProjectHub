<script>
	import RichText from '$lib/math/RichText.svelte';
	import { Trash2, Clock, PlayCircle, Archive, ChevronLeft } from 'lucide-svelte';
	import { deleteTask, moveTask } from '$lib/stores/tasks';

	export let task;
	export let isHero = false;
	export let showProgress = false;

	// Detect if this card is in the 'Done/Review' column
	$: isReview = task.status === 'review';
	$: isTodo = task.status === 'todo';
	$: isProgress = task.status === 'inprogress';

	// Calculate progress percentage (Only needed if NOT review)
	$: progressPct = task.estTime > 0 ? Math.min(100, (task.timeSpent / task.estTime) * 100) : 0;

	// Priority Colors
	// (case-insensitive: older rows may store 'high' instead of 'High')
	const pColors = { low: '#3ecf8e', medium: '#f5a524', high: '#f2545b' };
	$: pColor = pColors[String(task.priority || '').toLowerCase()] || '#8b8f97';
</script>

<div class="task-card" class:hero={isHero} style="--priority-color: {pColor}">
	<div class="card-top">
		<div class="priority-badge">
			<span class="p-dot"></span>{task.priority}
		</div>

		<!-- Mobile swipe hint — hidden on desktop -->
		{#if !isReview}
			<div class="swipe-hint" aria-hidden="true">
				<ChevronLeft size={14} />
			</div>
		{/if}

		{#if isHero}
			<div class="hero-label">
				<PlayCircle size={13} />
				<span>On the timer</span>
			</div>
		{/if}

		<button
			class="delete-btn"
			draggable="false"
			on:click|stopPropagation={() => deleteTask(task.id)}
			title="Delete permanently"
		>
			<Trash2 size={15} />
		</button>
	</div>

	<div class="card-body">
		<h4><RichText text={task.title} /></h4>
		{#if task.description}
			<p class="desc"><RichText text={task.description} /></p>
		{/if}

		<div class="meta-row">
			{#if isReview}
				<span class="meta-item done-time">
					<Clock size={14} />
					{Math.floor(task.timeSpent)}m spent
				</span>
			{:else}
				<span class="meta-item">
					<Clock size={14} />
					{task.estTime}m
				</span>
			{/if}
		</div>
	</div>

	{#if isProgress && (showProgress || task.timeSpent > 0)}
		<div class="progress-section">
			<div class="progress-labels">
				<span>Progress</span>
				<span>{Math.floor(task.timeSpent)}/{task.estTime}m</span>
			</div>
			<div class="progress-track">
				<div
					class="progress-fill"
					style="width: {progressPct}%; background: var(--priority-color)"
				></div>
			</div>
		</div>
	{/if}

	{#if isReview}
		<button
			class="finish-btn"
			draggable="false"
			on:click|stopPropagation={() => moveTask(task.id, 'archived')}
		>
			<Archive size={16} />
			<span>Finish Task</span>
		</button>
	{/if}
</div>

<style>
	.task-card {
		background: var(--card-bg);
		color: var(--card-text);
		border: 1px solid var(--card-border);
		border-radius: var(--radius-md, 12px);
		padding: 14px 16px 16px;
		box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
		cursor: grab;
		position: relative;
		overflow: visible;
		transition:
			transform 0.12s,
			box-shadow 0.12s,
			border-color 0.12s;
	}
	.task-card:hover {
		transform: translateY(-1px);
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
	}
	.task-card.hero {
		box-shadow:
			0 0 0 1px var(--priority-color) inset,
			0 6px 16px rgba(0, 0, 0, 0.12);
	}
	.task-card:active {
		cursor: grabbing;
	}

	/* Swipe hint chevron — only visible on mobile */
	.swipe-hint {
		display: none;
	}
	@media (max-width: 768px) {
		.swipe-hint {
			display: flex;
			align-items: center;
			color: var(--card-muted);
			opacity: 0.6;
			margin-left: 2px;
			flex-shrink: 0;
			animation: nudge 3s ease-in-out infinite;
		}
	}
	@keyframes nudge {
		0%,
		70%,
		100% {
			transform: translateX(0);
		}
		80% {
			transform: translateX(-4px);
		}
		90% {
			transform: translateX(-1px);
		}
	}

	/* Typography */
	h4 {
		margin: 0 0 4px 0;
		font-size: 0.98rem;
		line-height: 1.35;
		color: var(--card-text);
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	.desc {
		font-size: 0.85rem;
		line-height: 1.45;
		color: var(--card-text-2);
		margin: 0 0 10px 0;
		overflow: hidden;
		white-space: normal;
		word-break: break-word;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	/* Header */
	.card-top {
		display: flex;
		align-items: center;
		margin-bottom: 8px;
		gap: 6px;
		min-height: 28px;
	}
	.priority-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--card-text-2);
		text-transform: capitalize;
	}
	.p-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--priority-color);
	}
	.hero-label {
		font-size: 0.7rem;
		font-weight: 600;
		color: var(--priority-color);
		display: flex;
		align-items: center;
		gap: 5px;
		margin-left: auto;
		padding: 3px 8px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--priority-color) 14%, transparent);
	}
	.hero-label + .delete-btn {
		margin-left: 4px;
	}
	.delete-btn {
		margin-left: auto;
		background: transparent;
		border: none;
		color: var(--card-muted);
		cursor: pointer;
		/* 44×44 touch target on mobile; compact on desktop */
		width: 28px;
		height: 28px;
		margin-right: -6px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		padding: 0;
		opacity: 0;
		transition: opacity 0.12s, background 0.12s, color 0.12s;
		-webkit-tap-highlight-color: transparent;
	}
	.task-card:hover .delete-btn,
	.delete-btn:focus-visible {
		opacity: 1;
	}
	.delete-btn:hover {
		color: #e5484d;
		background: rgba(229, 72, 77, 0.1);
	}
	@media (max-width: 768px), (hover: none) {
		.delete-btn {
			opacity: 1;
			min-width: 44px;
			min-height: 44px;
			margin-right: -12px;
		}
	}

	/* Meta */
	.meta-row {
		display: flex;
		gap: 15px;
	}
	.meta-item {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8rem;
		color: var(--card-muted);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}

	/* "Time spent" in Review */
	.done-time {
		color: var(--card-text-2);
	}

	/* Progress Bar */
	.progress-section {
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--track);
	}
	.progress-labels {
		display: flex;
		justify-content: space-between;
		font-size: 0.75rem;
		color: var(--card-muted);
		margin-bottom: 6px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.progress-track {
		height: 4px;
		background: var(--track);
		width: 100%;
		border-radius: 999px;
		overflow: hidden;
	}
	.progress-fill {
		height: 100%;
		border-radius: 999px;
		transition: width 0.3s ease;
	}

	/* Finish button (Review column) */
	.finish-btn {
		margin-top: 12px;
		width: 100%;
		padding: 9px 12px;
		background: transparent;
		color: var(--card-text);
		border: 1px solid var(--card-border);
		border-radius: var(--radius-sm, 8px);
		font-weight: 600;
		font-size: 0.85rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		transition: background 0.15s, border-color 0.15s;
	}
	.task-card .finish-btn {
		border-color: color-mix(in srgb, var(--card-text) 16%, transparent);
	}
	.finish-btn:hover {
		background: color-mix(in srgb, var(--card-text) 7%, transparent);
	}
</style>
