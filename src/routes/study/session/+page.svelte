<script>
	// /study/session: the week's lectures. With ?course=…&topic=… it is one of them: a study
	// session with Claude, next to the notes from the Study map. Everything said is saved on the server after each reply, so closing the
	// tab loses nothing. The conversation runs in supabase/functions/academic-tutor.
	import RichText from '$lib/math/RichText.svelte';
	import { tick } from 'svelte';
	import { page } from '$app/stores';
	import { user } from '$lib/stores/auth';
	import { supabase } from '$lib/supabase';
	import { openSession, say, stopSession } from '$lib/academic/tutor.js';
	import { noteKeys } from '$lib/academic/notes.js';
	import { activityLabel } from '$lib/academic/plan.js';
	import { toLesson } from '$lib/shield/lesson.js';
	import { renderMarkdown } from '$lib/study/tree/markdown.js';
	import { typeset, loadTypeset } from '$lib/math/render.js';
	import LectureList from '$lib/components/academic/LectureList.svelte';
	import Lesson from '$lib/components/shield/Lesson.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import '$lib/components/study/study.css';
	import { ArrowLeft, Send, Check, Minus, X } from 'lucide-svelte';

	loadTypeset();
	$: md = (s) => renderMarkdown(s ?? '', $typeset);

	let item = null;
	let session = null; // { session_id, status, turn, messages, result }
	let notes = [];
	let showNotes = false;
	let pane = 'chat'; // phones show one side at a time
	let error = '';
	let draft = '';
	let pending = null; // what was just sent
	let writing = ''; // Claude's reply so far
	let busy = false;
	let leaving = false;
	let log;

	$: course = $page.url.searchParams.get('course') ?? '';
	$: topic = $page.url.searchParams.get('topic') ?? '';
	$: if ($user) load(course, topic);
	$: over = session && session.status !== 'open';
	$: questions = session?.result?.questions ?? [];
	$: right = (when) => questions.filter((q) => q[when] === 'right').length;

	let loaded = '';
	async function load(c, t) {
		if (loaded === `${c}/${t}`) return;
		loaded = `${c}/${t}`;
		item = session = null;
		notes = [];
		error = '';
		if (!c || !t) return; // the list of lectures shows instead
		loadNotes(noteKeys(t));
		try {
			({ item, session } = await openSession(c, t));
			showNotes = item.activity === 'learn'; // otherwise recall comes first
			toEnd();
		} catch (e) {
			error = e.message;
		}
	}

	async function loadNotes(keys) {
		if (!keys.length) return;
		const { data } = await supabase
			.from('study_tree_nodes')
			.select('node_key,title,course,content')
			.in('node_key', keys);
		notes = keys
			.map((k) => data?.find((n) => n.node_key === k))
			.filter((n) => n?.content)
			.map((n) => toLesson(n));
	}

	async function toEnd() {
		await tick();
		if (log) log.scrollTop = log.scrollHeight;
	}

	async function send({ wrapUp = false } = {}) {
		const text = draft.trim();
		if (busy || (session && !text && !wrapUp)) return;
		busy = true;
		error = '';
		writing = '';
		pending = session ? text || 'Wrap up, please.' : null;
		draft = '';
		toEnd();
		const day = new Date().toLocaleDateString('en-CA');
		const body = session
			? { session_id: session.session_id, turn: session.turn, text, wrap_up: wrapUp, day }
			: { course_id: course, topic_id: topic, day };
		try {
			session = await say(body, (t) => {
				const following = log && log.scrollHeight - log.scrollTop - log.clientHeight < 80;
				writing = t;
				if (following) toEnd();
			});
		} catch (e) {
			if (!(await caughtUp(e))) {
				error = e.dropped || e instanceof TypeError ? 'The connection dropped. Send it again.' : e.message;
				draft = text;
			}
		}
		pending = null;
		writing = '';
		busy = false;
		toEnd();
	}

	// The reply may have been saved although the connection broke on the way back.
	async function caughtUp(e) {
		if (!e.dropped && !(e instanceof TypeError)) return false;
		const turn = session?.turn ?? 0;
		for (const wait of [2000, 6000]) {
			await new Promise((r) => setTimeout(r, wait));
			const now = await openSession(course, topic, session?.session_id).catch(() => null);
			if (now?.session && now.session.turn > turn) {
				session = now.session;
				return true;
			}
		}
		return false;
	}

	async function leave() {
		busy = true;
		try {
			await stopSession(session.session_id);
			session = { ...session, status: 'stopped' };
		} catch (e) {
			error = e.message;
		}
		leaving = busy = false;
	}

	function key(e) {
		// a phone's return key makes a new line; the button sends
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches)
			return;
		e.preventDefault();
		send();
	}
	const ICON = { right: Check, partly: Minus, wrong: X };
	const MARK = { right: 'Right', partly: 'Partly right', wrong: 'Wrong' };
</script>

<svelte:head><title>Lecture · ProjectHub</title></svelte:head>

{#if !$user}
	<div class="center"><h2>Sign in to study</h2></div>
{:else if !course || !topic}
	<LectureList />
{:else if !item}
	<div class="center">
		<p role={error ? 'alert' : undefined}>{error || 'Loading…'}</p>
		{#if error}<a class="sbtn" href="/study/session">Back to lectures</a>{/if}
	</div>
{:else}
	<div class="page">
		<header>
			<a class="back" href="/study/session" aria-label="Back to lectures"><ArrowLeft size={18} /></a>
			<div class="title">
				<small>{activityLabel(item.activity)}</small>
				<h1><RichText text={item.title} /></h1>
			</div>
			{#if session && !over}
				<div class="acts">
					{#if leaving}
						<span class="ask">Leave without a score?</span>
						<button class="sbtn" disabled={busy} on:click={leave}>Leave</button>
						<button class="sbtn" on:click={() => (leaving = false)}>Keep going</button>
					{:else}
						<button class="sbtn" disabled={busy} on:click={() => send({ wrapUp: true })}
							>Wrap up</button
						>
						<button class="sbtn" disabled={busy} on:click={() => (leaving = true)}>Leave</button>
					{/if}
				</div>
			{/if}
		</header>

		{#if notes.length}
			<div class="switch">
				<Segmented
					full
					label="Show"
					bind:value={pane}
					options={[
						{ value: 'chat', label: 'Session' },
						{ value: 'notes', label: 'Notes' }
					]}
				/>
			</div>
		{/if}

		<div class="sides" class:alone={!notes.length}>
			{#if notes.length}
				<aside class="notes" class:away={pane !== 'notes'} aria-label="Notes">
					{#if showNotes}
						{#each notes as n (n.key)}
							<h2><RichText text={n.title} /></h2>
							<Lesson lesson={n} />
						{/each}
					{:else}
						<div class="hidden-notes">
							<p>Try it from memory first.</p>
							<button class="sbtn" on:click={() => (showNotes = true)}>Show my notes</button>
						</div>
					{/if}
				</aside>
			{/if}

			<section class="chat" class:away={notes.length && pane !== 'chat'} aria-label="Session">
				<div class="log" bind:this={log} aria-live="polite" aria-busy={busy}>
					{#if !session && !busy}
						<div class="start">
							<p>Claude teaches and questions you on this topic, then saves how it went.</p>
							<button class="sbtn primary" on:click={() => send()}>Start</button>
						</div>
					{/if}
					{#each session?.messages ?? [] as m, i (i)}
						{#if m.role === 'user'}
							<div class="mine"><RichText text={m.text} /></div>
						{:else}
							<div class="md">{@html md(m.text)}</div>
						{/if}
					{/each}
					{#if pending}<div class="mine"><RichText text={pending} /></div>{/if}
					{#if writing}
						<div class="md">{@html md(writing)}</div>
					{:else if busy && !leaving}
						<p class="wait">Claude is thinking…</p>
					{/if}
					{#if session?.status === 'finished'}
						<div class="result">
							<h2>Session finished</h2>
							<p class="score">
								{right('first_try')} of {questions.length} right the first time, {right('final')} by
								the end
							</p>
							<ul>
								{#each questions as q, i (i)}
									<li class={q.final}>
										<svelte:component this={ICON[q.final]} size={16} aria-label={MARK[q.final]} />
										<span
											><RichText text={q.question} />{#if q.first_try !== q.final}<small
													>{MARK[q.first_try]} at first</small
												>{/if}</span
										>
									</li>
								{/each}
							</ul>
							<div class="md">{@html md(session.result.feedback)}</div>
							<a class="sbtn primary" href="/study/session">Back to lectures</a>
						</div>
					{:else if over}
						<div class="result">
							<h2>Session left</h2>
							<p>No score was saved. This topic stays in your plan.</p>
							<a class="sbtn primary" href="/study/session">Back to lectures</a>
						</div>
					{/if}
				</div>
				{#if error}<p class="error" role="alert">{error}</p>{/if}
				{#if session && !over}
					<form on:submit|preventDefault={() => send()}>
						<textarea
							bind:value={draft}
							on:keydown={key}
							rows="3"
							maxlength="8000"
							aria-label="Your answer"
							placeholder="Your answer. Type maths any way you like."
						></textarea>
						<button class="sbtn primary" disabled={busy || !draft.trim()} aria-label="Send"
							><Send size={16} /></button
						>
					</form>
				{/if}
			</section>
		</div>
	</div>
{/if}

<style>
	.center {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		min-height: 50vh;
		text-align: center;
		color: var(--text-secondary);
	}
	a.sbtn {
		text-decoration: none;
	}
	.page {
		display: flex;
		flex-direction: column;
		gap: 14px;
		width: 100%;
		max-width: var(--page-max);
		margin: 0 auto;
		height: calc(100dvh - 110px);
		min-height: 420px;
		padding: 0 20px 14px;
		box-sizing: border-box;
	}
	header {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.back {
		display: flex;
		padding: 8px;
		border-radius: 999px;
		color: var(--text-secondary);
	}
	.back:hover {
		background: var(--input-bg);
		color: var(--text-primary);
	}
	.title {
		flex: 1;
		min-width: 0;
	}
	.title small {
		color: var(--text-muted);
	}
	h1 {
		margin: 0;
		font-size: 1.25rem;
		line-height: 1.25;
		color: var(--text-primary);
	}
	h2 {
		margin: 0 0 12px;
		font-size: 1.05rem;
		color: var(--text-primary);
	}
	.acts {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.ask {
		font-size: 0.88rem;
		color: var(--text-secondary);
	}
	.switch {
		display: none;
	}
	.sides {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 16px;
	}
	.sides.alone {
		grid-template-columns: minmax(0, 820px);
		justify-content: center;
	}
	.notes,
	.chat {
		min-height: 0;
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--surface);
	}
	.notes {
		overflow-y: auto;
		padding: 22px;
	}
	.notes :global(.lesson) {
		margin-bottom: 34px;
	}
	.hidden-notes {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		height: 100%;
		color: var(--text-secondary);
	}
	.chat {
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}
	.log {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 22px;
		line-height: 1.6;
		color: var(--text-primary);
		overflow-wrap: anywhere;
	}
	.start {
		margin: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		max-width: 340px;
		text-align: center;
		color: var(--text-secondary);
	}
	.mine {
		align-self: flex-end;
		max-width: 85%;
		padding: 10px 14px;
		border-radius: 16px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		white-space: pre-wrap;
	}
	.wait {
		margin: 0;
		color: var(--text-muted);
	}
	.result {
		padding: 18px;
		border: 1px solid var(--border);
		border-radius: 16px;
		background: var(--input-bg);
	}
	.score {
		margin: 0 0 12px;
		font-weight: 600;
	}
	.result ul {
		list-style: none;
		margin: 0 0 14px;
		padding: 0;
	}
	.result li {
		display: flex;
		gap: 9px;
		padding: 4px 0;
	}
	.result li :global(svg) {
		flex-shrink: 0;
		margin-top: 4px;
	}
	.right :global(svg) {
		color: var(--success);
	}
	.partly :global(svg) {
		color: var(--warning);
	}
	.wrong :global(svg) {
		color: var(--danger);
	}
	.result small {
		margin-left: 8px;
		color: var(--text-muted);
	}
	.result .sbtn {
		margin-top: 14px;
	}
	.error {
		margin: 0;
		padding: 10px 22px;
		color: var(--danger);
		font-size: 0.9rem;
	}
	form {
		display: flex;
		align-items: flex-end;
		gap: 10px;
		padding: 12px;
		border-top: 1px solid var(--border);
	}
	textarea {
		flex: 1;
		min-width: 0;
		resize: none;
		padding: 10px 12px;
		border-radius: 12px;
		border: 1px solid var(--border);
		background: var(--input-bg);
		color: var(--text-primary);
		font: inherit;
		font-size: 1rem;
	}
	.chat :global(.md p),
	.chat :global(.md ul),
	.chat :global(.md ol) {
		margin: 0 0 10px;
	}
	.chat :global(.md > :last-child) {
		margin-bottom: 0;
	}
	.chat :global(.md ul),
	.chat :global(.md ol) {
		padding-left: 22px;
	}
	.chat :global(.md pre),
	.chat :global(.md .table),
	.chat :global(.md .math-block) {
		overflow-x: auto;
		overflow-y: hidden;
		max-width: 100%;
	}
	.chat :global(.md th),
	.chat :global(.md td) {
		padding: 6px 10px;
		border-bottom: 1px solid var(--border);
		text-align: left;
	}
	@media (max-width: 900px) {
		.switch {
			display: block;
		}
		.sides {
			grid-template-columns: minmax(0, 1fr);
		}
		.away {
			display: none;
		}
	}
	@media (max-width: 768px) {
		.page {
			height: calc(100dvh - 90px - env(safe-area-inset-bottom));
			padding: 0 14px 10px;
		}
		header {
			flex-wrap: wrap;
		}
		.acts {
			width: 100%;
		}
		.log,
		.notes {
			padding: 16px;
		}
	}
</style>
