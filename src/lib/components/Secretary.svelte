<script>
	// The Secretary: the one agent Jeff talks to. Type, talk, or send a photo or PDF.
	// It reads the hub and acts on it through the hq-secretary edge function, and answers
	// out loud through hq-voice (the browser's most natural voice if that isn't set up).
	//
	// Talk is a hands-free voice session, like a call: it listens the whole time, answers
	// when he pauses, stops talking the moment he cuts in, and ends when he taps End,
	// says "that's all", or stays quiet for a few minutes.
	import { onMount, onDestroy, tick, createEventDispatcher } from 'svelte';
	import { goto } from '$app/navigation';
	import { Mic, MicOff, Send, Paperclip, Volume2, VolumeX, X, Radio, Trash2 } from 'lucide-svelte';
	import * as sec from '$lib/secretary';
	import { say, prepare, stop as stopVoice, loadVoices } from '$lib/speech';
	import { loadTasks, moveTask, tasks } from '$lib/stores/tasks';
	import { timer } from '$lib/stores/timer';
	import { addToast } from '$lib/stores/toast';
	import { get } from 'svelte/store';

	const dispatch = createEventDispatcher();
	const QUIET_END_MS = 3 * 60 * 1000; // a voice session ends after 3 quiet minutes

	let messages = [];
	let draft = '';
	let files = []; // { name, media_type, data }
	let state = 'idle'; // idle | thinking | listening | speaking
	let partial = '';
	let setup = ''; // '' | 'setup' | 'deploy' | 'private'
	let talk = false; // hands-free voice session
	let speakAll = false; // read typed replies aloud too
	let listener = null; // one-shot mic
	let ears = null; // voice session mic
	let saying = ''; // the reply being spoken (to tell his voice from its echo)
	let cut = false; // he cut in: stop speaking
	let pending = []; // things he said while it was thinking
	let lastHeard = 0;
	let spokeUntil = 0; // when it last stopped speaking (its echo can trail a moment)
	let quietTimer;
	let scroller;
	let fileInput;
	let input;
	const canListen = sec.canListen();

	const SUGGEST = [
		"What's on today?",
		'Anything new from the agents?',
		'Start focus on my top task'
	];

	onMount(() => {
		messages = sec.loadHistory();
		speakAll = localStorage.getItem('secretary:speak') === '1';
		loadVoices();
		scrollDown();
	});
	onDestroy(() => endTalk());

	async function scrollDown() {
		await tick();
		if (scroller) scroller.scrollTop = scroller.scrollHeight;
	}

	function toggleSpeakAll() {
		speakAll = !speakAll;
		localStorage.setItem('secretary:speak', speakAll ? '1' : '0');
		if (!speakAll && state === 'speaking') hush();
	}

	// Speak a reply sentence by sentence: the first one starts sooner, and a cut-in
	// stops it between (or in the middle of) sentences.
	async function speak(text) {
		saying = text;
		cut = false;
		state = 'speaking';
		const parts = sec.sentences(text);
		for (let i = 0; i < parts.length && !cut; i++) {
			if (parts[i + 1]) prepare(parts[i + 1], sec.SECRETARY_VOICE);
			await say(parts[i], sec.SECRETARY_VOICE);
		}
		spokeUntil = Date.now();
		if (state === 'speaking') state = talk ? 'listening' : 'idle';
	}
	// Could this be its own voice coming back through the mic?
	const echo = (heard) =>
		!cut && (state === 'speaking' || Date.now() - spokeUntil < 1500) && sec.isEcho(heard, saying);

	function hush() {
		cut = true;
		stopVoice();
	}

	async function send(text = draft, { spoken = false } = {}) {
		text = text.trim();
		if (!text && !files.length) return;
		if (state === 'thinking') {
			if (spoken) pending = [...pending, text];
			return;
		}
		hush();
		const attach = files;
		const msg = { role: 'user', text: text || 'Here you go.', at: Date.now() };
		if (attach.length) msg.files = attach.map((f) => f.name);
		messages = [...messages, msg];
		draft = '';
		files = [];
		sec.saveHistory(messages);
		scrollDown();
		state = 'thinking';
		try {
			const res = await sec.ask(
				messages,
				attach.map(({ media_type, data, name }) => ({ media_type, data, name }))
			);
			setup = '';
			messages = [...messages, { role: 'assistant', text: res.reply, at: Date.now() }];
			sec.saveHistory(messages);
			scrollDown();
			await act(res);
			state = 'idle';
			// He spoke again while it was thinking: answer that instead of reading this out.
			if (pending.length) {
				const next = pending.join(' ');
				pending = [];
				return send(next, { spoken: true });
			}
			if (spoken || talk || speakAll) await speak(res.reply);
		} catch (e) {
			if (e.code) setup = e.code;
			messages = [...messages, { role: 'assistant', text: e.message, error: true, at: Date.now() }];
			sec.saveHistory(messages);
			scrollDown();
			pending = [];
			if (e.code) endTalk(); // not set up yet: no point keeping the mic open
		} finally {
			if (state === 'thinking') state = 'idle';
			if (talk && state === 'idle') state = 'listening';
		}
	}

	// Carry out what the Secretary did or asked the screen to do.
	async function act({ actions, changed }) {
		if (changed.includes('tasks')) await loadTasks();
		if (changed.length) dispatch('changed', { changed });
		for (const a of actions) {
			if (a.type === 'start_focus') {
				const t = get(tasks).find((x) => x.id === a.task_id);
				if (t && t.status !== 'inprogress') await moveTask(a.task_id, 'inprogress', 0);
				timer.setModeWithDuration('pomodoro', a.minutes || 25);
				timer.start();
				addToast(`Focus started: ${a.title ?? 'task'}`, 'success');
			} else if (a.type === 'open_page' && typeof a.path === 'string' && a.path.startsWith('/')) {
				goto(a.path);
			}
		}
	}

	// ── voice session ──
	function startTalk() {
		if (!canListen) return;
		talk = true;
		lastHeard = Date.now();
		if (state === 'idle') state = 'listening';
		ears = sec.startEars({
			onSpeech: (heard) => {
				// While it speaks, the mic also hears the speakers: only his own words cut in.
				if (echo(heard)) return;
				lastHeard = Date.now();
				if (state === 'speaking') {
					hush();
					state = 'listening';
				}
				partial = heard;
			},
			onUtterance: (heard) => {
				partial = '';
				if (echo(heard)) return;
				lastHeard = Date.now();
				if (sec.isGoodbye(heard)) return endTalk();
				send(heard, { spoken: true });
			}
		});
		clearInterval(quietTimer);
		quietTimer = setInterval(() => {
			if (talk && state === 'listening' && Date.now() - lastHeard > QUIET_END_MS) endTalk();
			if (talk && ears && !ears.alive) endTalk(); // mic permission refused
		}, 5000);
	}

	function endTalk() {
		talk = false;
		ears?.stop();
		ears = null;
		listener?.stop();
		clearInterval(quietTimer);
		partial = '';
		pending = [];
		hush();
		if (state === 'listening' || state === 'speaking') state = 'idle';
	}

	function toggleTalk() {
		if (talk) endTalk();
		else startTalk();
	}

	// The mic button: in a voice session it cuts the Secretary off; otherwise it listens once.
	async function micClick() {
		if (talk) {
			if (state === 'speaking') {
				hush();
				state = 'listening';
			}
			return;
		}
		if (state === 'listening') return listener?.stop();
		hush();
		state = 'listening';
		partial = '';
		listener = sec.listenOnce({ onPartial: (t) => (partial = t) });
		const heard = await listener.done;
		listener = null;
		partial = '';
		if (state === 'listening') state = 'idle';
		if (heard) send(heard, { spoken: true });
	}

	async function pickFiles(e) {
		for (const f of Array.from(e.target.files ?? []).slice(0, 4 - files.length)) {
			try {
				files = [...files, await sec.fileToAttachment(f)];
			} catch (err) {
				addToast(err.message, 'error');
			}
		}
		e.target.value = '';
		input?.focus();
	}

	function onKey(e) {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			send();
		}
	}

	function clear() {
		messages = [];
		sec.clearHistory();
	}

	$: status =
		state === 'listening'
			? partial || (talk ? 'Listening, just talk' : 'Listening…')
			: state === 'thinking'
				? partial || 'Thinking…'
				: state === 'speaking'
					? talk
						? 'Speaking, talk over me to cut in'
						: 'Speaking'
					: 'Here when you need me';
</script>

<section class="card secretary" aria-label="Secretary">
	<header>
		<div class="core {state}" aria-hidden="true">
			<span class="ring"></span>
			<span class="dot"></span>
		</div>
		<div class="who">
			<h3>Secretary</h3>
			<span class="status" class:live={state !== 'idle'}>{status}</span>
		</div>
		<div class="tools">
			{#if canListen}
				<button
					class="icon-btn talk"
					class:on={talk}
					on:click={toggleTalk}
					title={talk ? 'End voice session' : 'Start a voice session'}
					aria-pressed={talk}
				>
					<Radio size={15} />
					<span>{talk ? 'End' : 'Talk'}</span>
				</button>
			{/if}
			<button
				class="icon-btn"
				class:on={speakAll}
				on:click={toggleSpeakAll}
				title={speakAll ? 'Stop reading replies aloud' : 'Read every reply aloud'}
				aria-pressed={speakAll}
			>
				{#if speakAll}<Volume2 size={15} />{:else}<VolumeX size={15} />{/if}
			</button>
			{#if messages.length}
				<button class="icon-btn" on:click={clear} title="Clear this conversation"
					><Trash2 size={15} /></button
				>
			{/if}
		</div>
	</header>

	<div class="log" bind:this={scroller}>
		{#if setup === 'setup'}
			<div class="notice">
				<strong>One step to switch me on</strong>
				<p>
					Add your Claude API key in Supabase under Edge Functions, Secrets, named
					<code>ANTHROPIC_API_KEY</code>. Never paste the key into a chat.
				</p>
			</div>
		{:else if setup === 'deploy'}
			<div class="notice">
				<strong>Not deployed yet</strong>
				<p>The <code>hq-secretary</code> edge function isn't on Supabase yet.</p>
			</div>
		{/if}

		{#each messages as m (m.at + m.role)}
			<div class="msg {m.role}" class:error={m.error}>
				<p>{m.text}</p>
				{#if m.files?.length}<span class="files">{m.files.join(', ')}</span>{/if}
			</div>
		{:else}
			<div class="empty">
				<p>Tell me anything: what you need done, what to remember, what to ask a manager.</p>
				<div class="chips">
					{#each SUGGEST as s}
						<button class="chip" on:click={() => send(s)}>{s}</button>
					{/each}
				</div>
			</div>
		{/each}
		{#if state === 'thinking'}
			<div class="msg assistant typing" aria-label="Thinking">
				<span></span><span></span><span></span>
			</div>
		{/if}
	</div>

	{#if files.length}
		<div class="attached">
			{#each files as f, i (f.name + i)}
				<span class="file">
					{f.name}
					<button on:click={() => (files = files.filter((_, j) => j !== i))} title="Remove"
						><X size={12} /></button
					>
				</span>
			{/each}
		</div>
	{/if}

	<div class="composer">
		<input
			type="file"
			accept="image/*,application/pdf"
			multiple
			hidden
			bind:this={fileInput}
			on:change={pickFiles}
		/>
		<button
			class="icon-btn"
			on:click={() => fileInput.click()}
			title="Send a photo or PDF"
			disabled={files.length >= 4}
		>
			<Paperclip size={16} />
		</button>
		<textarea
			rows="1"
			placeholder={state === 'listening' ? 'Listening…' : 'Message your Secretary'}
			bind:value={draft}
			bind:this={input}
			on:keydown={onKey}
		></textarea>
		{#if canListen}
			<button
				class="icon-btn mic"
				class:on={state === 'listening'}
				on:click={micClick}
				title={talk ? 'Stop it talking' : state === 'listening' ? 'Stop listening' : 'Speak'}
			>
				{#if state === 'listening'}<MicOff size={16} />{:else}<Mic size={16} />{/if}
			</button>
		{/if}
		<button
			class="send"
			on:click={() => send()}
			disabled={(!draft.trim() && !files.length) || state === 'thinking'}
			title="Send"
		>
			<Send size={15} />
		</button>
	</div>
</section>

<style>
	.secretary {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-height: 0;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 16px;
	}
	header {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.who {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}
	.status {
		font-size: 0.78rem;
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.status.live {
		color: var(--color-primary);
	}

	/* the glowing core: still when idle, breathes while listening, pulses while speaking */
	.core {
		position: relative;
		width: 38px;
		height: 38px;
		flex: none;
	}
	.core .dot {
		position: absolute;
		inset: 11px;
		border-radius: 50%;
		background: var(--color-primary);
		box-shadow: 0 0 14px color-mix(in srgb, var(--color-primary) 60%, transparent);
	}
	.core .ring {
		position: absolute;
		inset: 0;
		border-radius: 50%;
		border: 1.5px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
	}
	.core.listening .ring {
		animation: breathe 1.4s ease-in-out infinite;
	}
	.core.speaking .dot {
		animation: pulse 0.5s ease-in-out infinite alternate;
	}
	.core.thinking .ring {
		border-top-color: transparent;
		animation: spin 0.9s linear infinite;
	}
	@keyframes breathe {
		50% {
			transform: scale(1.18);
			opacity: 0.5;
		}
	}
	@keyframes pulse {
		to {
			transform: scale(1.25);
		}
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.tools {
		display: flex;
		gap: 6px;
	}
	.icon-btn {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 10px;
		padding: 7px 9px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
	.icon-btn:hover:not(:disabled) {
		color: var(--text-primary);
		border-color: var(--border-strong);
	}
	.icon-btn.on {
		color: var(--color-primary);
		border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
	}
	.icon-btn:disabled {
		opacity: 0.4;
		cursor: default;
	}

	.log {
		flex: 1;
		min-height: 160px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-right: 2px;
	}
	.msg {
		max-width: 86%;
		padding: 9px 12px;
		border-radius: 14px;
		font-size: 0.9rem;
		line-height: 1.45;
	}
	.msg p {
		margin: 0;
		white-space: pre-wrap;
		word-break: break-word;
	}
	.msg.user {
		align-self: flex-end;
		background: color-mix(in srgb, var(--color-primary) 22%, var(--surface));
		border-bottom-right-radius: 4px;
	}
	.msg.assistant {
		align-self: flex-start;
		background: var(--card-bg);
		border: 1px solid var(--card-border);
		border-bottom-left-radius: 4px;
	}
	.msg.error {
		border-color: color-mix(in srgb, var(--danger) 50%, transparent);
		color: var(--text-secondary);
	}
	.files {
		display: block;
		margin-top: 4px;
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.typing {
		display: flex;
		gap: 4px;
	}
	.typing span {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--text-muted);
		animation: blink 1s infinite;
	}
	.typing span:nth-child(2) {
		animation-delay: 0.15s;
	}
	.typing span:nth-child(3) {
		animation-delay: 0.3s;
	}
	@keyframes blink {
		50% {
			opacity: 0.25;
		}
	}

	.empty {
		margin: auto 0;
		color: var(--text-muted);
		font-size: 0.88rem;
	}
	.empty p {
		margin: 0 0 10px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 999px;
		padding: 6px 11px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
	.chip:hover {
		color: var(--text-primary);
		border-color: var(--border-strong);
	}

	.notice {
		background: color-mix(in srgb, var(--warning) 10%, var(--surface));
		border: 1px solid color-mix(in srgb, var(--warning) 40%, transparent);
		border-radius: 12px;
		padding: 10px 12px;
		font-size: 0.85rem;
	}
	.notice p {
		margin: 4px 0 0;
		color: var(--text-secondary);
	}

	.attached {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.file {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.78rem;
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 3px 4px 3px 8px;
		max-width: 220px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.file button {
		display: inline-flex;
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		padding: 2px;
	}

	.composer {
		display: flex;
		align-items: flex-end;
		gap: 6px;
	}
	textarea {
		flex: 1;
		resize: none;
		min-height: 38px;
		max-height: 120px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 12px;
		padding: 9px 12px;
		font: inherit;
		font-size: 0.9rem;
		box-sizing: border-box;
		field-sizing: content;
	}
	textarea:focus {
		outline: none;
		border-color: var(--border-strong);
	}
	.composer .icon-btn {
		height: 38px;
	}
	.send {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 38px;
		width: 40px;
		border: none;
		border-radius: 12px;
		background: var(--color-primary);
		color: var(--on-primary);
		cursor: pointer;
	}
	.send:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>
