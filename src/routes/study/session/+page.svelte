<script>
	// /study/session: the week's lectures. With ?course=…&topic=… it is one of them: a study
	// session with Claude, taken one of three ways: one thing at a time, side by side with the
	// video, animation, graph and notes, or by voice. All three are the same session, so the
	// switch can be used in the middle. Everything said is saved on the server after each reply,
	// so closing the tab loses nothing. The conversation runs in supabase/functions/academic-tutor.
	import RichText from '$lib/math/RichText.svelte';
	import { page } from '$app/stores';
	import { user } from '$lib/stores/auth';
	import { supabase } from '$lib/supabase';
	import { openSession, say, stopSession } from '$lib/academic/tutor.js';
	import { noteKeys } from '$lib/academic/notes.js';
	import { activityLabel } from '$lib/academic/plan.js';
	import { parse, place, aside, answerText, answered, blank, embed } from '$lib/academic/blocks.js';
	import { firstGraph } from '$lib/academic/graphs.js';
	import { canTalk } from '$lib/academic/voice.js';
	import { toLesson } from '$lib/shield/lesson.js';
	import { loadAnimations } from '$lib/study/viz/animations.js';
	import LectureList from '$lib/components/academic/LectureList.svelte';
	import Guided from '$lib/components/academic/Guided.svelte';
	import SideBySide from '$lib/components/academic/SideBySide.svelte';
	import Media from '$lib/components/academic/Media.svelte';
	import Log from '$lib/components/academic/Log.svelte';
	import Result from '$lib/components/academic/Result.svelte';
	import Lesson from '$lib/components/shield/Lesson.svelte';
	import Segmented from '$lib/components/ui/Segmented.svelte';
	import '$lib/components/study/study.css';
	import { ArrowLeft } from 'lucide-svelte';

	const VIEWS = [
		{ value: 'guided', label: 'One at a time' },
		{ value: 'side', label: 'Side by side' },
		...(canTalk() ? [{ value: 'talk', label: 'Talk' }] : [])
	];
	const keep = (k, v) => {
		try {
			if (v === undefined) return localStorage.getItem(k);
			localStorage.setItem(k, v);
		} catch {
			return null; // private browsing: nothing is remembered
		}
	};
	let view = keep('lecture-view');
	if (!VIEWS.some((v) => v.value === view)) view = 'guided';
	$: keep('lecture-view', view);

	let item = null;
	let session = null; // { session_id, status, turn, messages, result }
	let media = null; // { videos, animation, graph, notes }
	let animationTitle = '';
	let error = '';
	let values = {}; // answers being given, by question
	let free = ''; // the answer to a message without question boxes
	let question = ''; // what is being asked of Claude in the middle of a round
	let pending = null; // what was just sent
	let writing = ''; // Claude's reply so far
	let busy = false;
	let width = 1400;
	// a wide screen shows the notes beside the video, animation and graph
	$: together = width >= 1100 && item?.activity === 'learn' && media?.notes.length > 0 && (media.videos.length > 0 || !!media.animation || !!media.graph);
	let leaving = false;
	let past = false; // once it is over, the conversation is a tap away

	$: course = $page.url.searchParams.get('course') ?? '';
	$: topic = $page.url.searchParams.get('topic') ?? '';
	$: if ($user) load(course, topic);
	$: over = !!session && session.status !== 'open';

	// everything said, including what is on its way
	$: messages = [
		...(session?.messages ?? []),
		...(pending ? [{ role: 'user', text: pending }] : []),
		...(writing ? [{ role: 'assistant', text: writing }] : [])
	];
	$: now = place(messages, !!writing);
	$: parts = parse(now.round, now.writing);
	$: asks = parts.filter((p) => p.type === 'ask');
	$: lesson = { parts, earlier: now.before, round: now.at, asides: now.asides, writing: now.writing, media, busy };
	$: for (const a of asks) values[a.q] ??= blank();

	// half-given answers survive a reload
	$: if (session && !busy) keep('lecture-draft', JSON.stringify({ id: session.session_id, values, free, question }));
	function restore() {
		try {
			const d = JSON.parse(keep('lecture-draft'));
			if (d?.id === session?.session_id) ({ values, free, question = '' } = d);
		} catch {
			// nothing kept
		}
	}

	let loaded = '';
	async function load(c, t) {
		if (loaded === `${c}/${t}`) return;
		loaded = `${c}/${t}`;
		item = session = media = null;
		values = {};
		free = question = error = '';
		if (!c || !t) return; // the list of lectures shows instead
		const things = loadMedia(t);
		try {
			const r = await openSession(c, t);
			media = await things;
			({ item, session } = r);
			if (session) restore();
		} catch (e) {
			error = e.message;
		}
	}

	async function loadMedia(t) {
		const keys = noteKeys(t);
		const [found, lib] = await Promise.all([
			keys.length
				? supabase.from('study_tree_nodes').select('node_key,title,course,content').in('node_key', keys)
				: { data: [] },
			loadAnimations().catch(() => null)
		]).catch(() => [{ data: [] }, null]);
		const notes = keys
			.map((k) => found.data?.find((n) => n.node_key === k))
			.filter((n) => n?.content)
			.map((n) => toLesson(n));
		const id = t.toUpperCase();
		const info = lib?.info(id);
		animationTitle = info?.title ?? '';
		return {
			notes,
			videos: notes.map((n) => n.video).filter((v) => v && embed(v.url)),
			animation: info ? id : null,
			graph: firstGraph(t)
		};
	}

	async function send({ text = '', wrapUp = false, sent = [], clear = () => {} } = {}) {
		if (busy || (session && !text && !wrapUp)) return;
		busy = true;
		error = '';
		writing = '';
		pending = session ? text || 'Wrap up, please.' : null;
		const day = new Date().toLocaleDateString('en-CA');
		const body = session
			? { session_id: session.session_id, turn: session.turn, text, wrap_up: wrapUp, day }
			: {
					course_id: course,
					topic_id: topic,
					day,
					media: {
						videos: media.videos.map((v) => v.title ?? 'Video'),
						animation: media.animation ? animationTitle : ''
					}
				};
		const turn = session?.turn ?? 0;
		try {
			session = await say(body, (t) => (writing = t));
		} catch (e) {
			if (!(await caughtUp(e)))
				error = e.dropped || e instanceof TypeError ? 'The connection dropped. Send it again.' : e.message;
		}
		if (session && session.turn > turn) {
			for (const a of sent) delete values[a.q];
			values = values;
			clear();
		}
		pending = null;
		writing = '';
		busy = false;
	}
	const given = () => asks.some((a) => answered(values[a.q]));
	const answers = () => answerText(asks, asks.map((a) => values[a.q]));
	const start = () => send();
	const answer = () => given() && send({ text: answers(), sent: asks });
	const tell = () => send({ text: free.trim(), clear: () => (free = '') });
	const ask = ({ detail: d }) => {
		// a ready-made question leaves what is being typed alone
		const typed = d.text === question.trim();
		return send({ text: aside(d.text, d.about), clear: () => typed && (question = '') });
	};
	const wrapUp = () => (given() ? send({ text: answers(), sent: asks, wrapUp: true }) : send({ wrapUp: true }));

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
</script>

<svelte:window bind:innerWidth={width} />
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
			{#if !over}<div class="views"><Segmented full size="sm" label="How to take this lecture" bind:value={view} options={VIEWS} /></div>{/if}
			{#if session && !over}
				<div class="acts">
					{#if leaving}
						<span class="ask">Leave without a score?</span>
						<button class="sbtn" disabled={busy} on:click={leave}>Leave</button>
						<button class="sbtn" on:click={() => (leaving = false)}>Keep going</button>
					{:else}
						<button class="sbtn" disabled={busy} on:click={wrapUp}>Wrap up</button>
						<button class="sbtn" disabled={busy} on:click={() => (leaving = true)}>Leave</button>
					{/if}
				</div>
			{/if}
		</header>

		{#if over}
			<div class="end">
				<Result {session} />
				{#if messages.length}
					<button class="sbtn past" aria-expanded={past} on:click={() => (past = !past)}>{past ? 'Hide the conversation' : 'Show the conversation'}</button>
					{#if past}<div class="log"><Log {messages} {media} plain /></div>{/if}
				{/if}
			</div>
		{:else if !session && !busy}
			<div class="start" class:two={together}>
				<div class="words">
					<div class="go">
						<p>
							{#if item.activity === 'learn'}
								Look around first if you like. Then Claude teaches this, lets you try it, and checks what stuck.
							{:else}
								Claude starts with questions, so try it from memory first.
							{/if}
							{#if view === 'talk'}It reads everything out loud and listens for your answers.{/if}
						</p>
						<button class="sbtn primary" on:click={start}>Start</button>
					</div>
					{#if together}
						{#each media.notes as n (n.key)}
							<h2><RichText text={n.title} /></h2>
							<Lesson lesson={{ ...n, video: null, visual: null }} />
						{/each}
					{/if}
				</div>
				{#if item.activity === 'learn'}<div class="look"><Media {media} notes={!together} /></div>{/if}
			</div>
		{:else if view === 'side'}
			<SideBySide {...lesson} bind:values bind:free bind:question notesOpen={item.activity === 'learn'} on:answer={answer} on:say={tell} on:ask={ask} />
		{:else}
			<Guided {...lesson} bind:values bind:free bind:question talk={view === 'talk'} on:answer={answer} on:say={tell} on:ask={ask} />
		{/if}
		{#if error}<p class="error" role="alert">{error}</p>{/if}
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
	.views {
		width: 330px;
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
	.start,
	.end {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 18px;
		width: 100%;
		max-width: 1100px;
		margin: 0 auto;
		color: var(--text-primary);
	}
	.start.two {
		max-width: 1560px;
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		grid-template-rows: minmax(0, 1fr);
		overflow: hidden;
	}
	.two .words,
	.two .look {
		min-height: 0;
		overflow-y: auto;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.past {
		align-self: flex-start;
	}
	.log {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.go {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 18px;
		padding: 16px 20px;
		border: 1px solid var(--border);
		border-radius: 20px;
		background: var(--surface);
	}
	.go p {
		margin: 0;
		color: var(--text-secondary);
	}
	.go button {
		padding: 12px 28px;
		font-size: 1rem;
	}
	.error {
		margin: 0 auto;
		color: var(--danger);
		font-size: 0.92rem;
	}
	@media (max-width: 1000px) {
		header {
			flex-wrap: wrap;
		}
		.title {
			flex-basis: 60%;
		}
		.views {
			order: 3;
			flex: 1;
			min-width: 260px;
		}
	}
	@media (max-width: 768px) {
		.page {
			height: calc(100dvh - 90px - env(safe-area-inset-bottom));
			padding: 0 12px 10px;
		}
		.views {
			width: 100%;
			flex-basis: 100%;
		}
		.acts {
			order: 4;
			width: 100%;
		}
	}
</style>
