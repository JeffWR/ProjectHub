<script>
	// Study: Jeff's UCI class tracker — deadlines, sessions, spaced review, exam prep orders.
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as study from '$lib/study';
	import * as hq from '$lib/hq';
	import {
		BookOpen,
		Plus,
		X,
		Trash2,
		CheckCircle,
		Circle,
		Clock,
		Brain,
		CalendarCheck,
		Zap,
		ChevronDown,
		ChevronUp
	} from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';

	// ── forms ──────────────────────────────────────────────────────────────────
	let showCourseForm = false;
	let courseForm = { code: '', name: '', term: '', color: '#7b8cde' };

	let showDeadlineForm = false;
	let deadlineForm = { course_id: '', title: '', kind: 'hw', due: '', weight: '' };

	let showSessionForm = false;
	let sessionForm = { course_id: '', topic: '', minutes: 25, confidence: 3, start: '' };

	// exam prep modal
	let prepCourse = null;
	let prepExam = null;
	let prepWeakTopics = '';

	// per-course deadlines expanded state
	let expanded = {};

	// ── load ───────────────────────────────────────────────────────────────────
	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await study.loadAll();
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
		return () => clearInterval(t);
	});
	$: if ($user && !data && !loading && !loadError) refresh();

	// ── actions ────────────────────────────────────────────────────────────────
	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	function submitCourse() {
		if (!courseForm.code.trim() || !courseForm.name.trim() || !courseForm.term.trim()) return;
		act(async () => {
			await study.addCourse({ ...courseForm, code: courseForm.code.trim(), name: courseForm.name.trim(), term: courseForm.term.trim() });
			courseForm = { code: '', name: '', term: '', color: '#7b8cde' };
			showCourseForm = false;
		}, 'Course added');
	}

	function submitDeadline() {
		if (!deadlineForm.course_id || !deadlineForm.title.trim() || !deadlineForm.due) return;
		act(async () => {
			await study.addDeadline({
				...deadlineForm,
				title: deadlineForm.title.trim(),
				weight: deadlineForm.weight === '' ? null : Number(deadlineForm.weight),
				due: new Date(deadlineForm.due).toISOString()
			});
			deadlineForm = { course_id: '', title: '', kind: 'hw', due: '', weight: '' };
			showDeadlineForm = false;
		}, 'Deadline added');
	}

	function submitSession() {
		if (!sessionForm.course_id || !sessionForm.topic.trim() || !sessionForm.minutes) return;
		act(async () => {
			await study.logSession({
				...sessionForm,
				topic: sessionForm.topic.trim(),
				minutes: Number(sessionForm.minutes),
				confidence: Number(sessionForm.confidence),
				start: sessionForm.start ? new Date(sessionForm.start).toISOString() : new Date().toISOString()
			});
			sessionForm = { course_id: '', topic: '', minutes: 25, confidence: 3, start: '' };
			showSessionForm = false;
		}, 'Session logged');
	}

	function openPrepModal(course) {
		prepCourse = course;
		const exams = data.deadlines.filter(
			(d) => d.course_id === course.id && d.kind === 'exam' && !d.done
		);
		prepExam = exams.length ? exams[0] : null;
		prepWeakTopics = weakTopics(course.id).map((s) => s.topic).join(', ');
	}

	function submitPrepOrder() {
		if (!prepCourse) return;
		const examDate = prepExam ? new Date(prepExam.due).toLocaleDateString() : 'upcoming';
		const title = `Exam prep plan: ${prepCourse.code} ${prepCourse.name}`;
		const instructions = [
			`Course: ${prepCourse.code} — ${prepCourse.name}`,
			prepExam ? `Exam: ${prepExam.title} on ${examDate}` : 'Upcoming exam',
			prepWeakTopics ? `Weak topics: ${prepWeakTopics}` : ''
		].filter(Boolean).join('\n');
		act(
			async () => {
				await hq.addOrder({
					title,
					instructions,
					skill: 'produce',
					priority: 1,
					run_after: new Date().toISOString()
				});
				prepCourse = null;
			},
			'Exam prep order sent to HQ'
		);
	}

	// ── derived ────────────────────────────────────────────────────────────────
	$: week = data ? study.thisWeek(data.deadlines) : [];
	$: reviewList = data ? study.spacedReview(data.sessions) : [];
	$: courseMap = Object.fromEntries((data?.courses ?? []).map((c) => [c.id, c]));

	function courseDeadlines(courseId) {
		return (data?.deadlines ?? [])
			.filter((d) => d.course_id === courseId)
			.sort((a, b) => new Date(a.due) - new Date(b.due));
	}

	function courseHours(courseId) {
		return (data?.sessions ?? [])
			.filter((s) => s.course_id === courseId)
			.reduce((sum, s) => sum + s.minutes, 0) / 60;
	}

	function weakTopics(courseId) {
		return study.spacedReview(data?.sessions ?? []).filter((s) => s.course_id === courseId);
	}

	function daysUntil(due) {
		return Math.ceil((new Date(due) - Date.now()) / (1000 * 60 * 60 * 24));
	}

	function fmtDue(due) {
		const d = new Date(due);
		return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
	}

	function urgencyClass(due, done) {
		if (done) return 'done';
		const days = daysUntil(due);
		if (days < 0) return 'overdue';
		if (days <= 2) return 'urgent';
		if (days <= 5) return 'soon';
		return '';
	}
</script>

{#if !$user}
	<div class="sign-in">
		<BookOpen size={40} />
		<h2>Study</h2>
		<p>Sign in to track your UCI classes.</p>
	</div>
{:else if loading && !data}
	<div class="sign-in"><p>Loading…</p></div>
{:else if loadError}
	<div class="sign-in">
		<p class="error">{loadError}</p>
		<button class="primary" on:click={refresh}>Retry</button>
	</div>
{:else if data?.private}
	<div class="sign-in"><p>Study is private to the owner.</p></div>
{:else}
	<div class="study">
		<!-- ── header ─────────────────────────────────────────────────────────── -->
		<div class="topbar">
			<h2><BookOpen size={20} /> Study</h2>
			<div class="actions">
				<button class="ghost" on:click={() => (showSessionForm = !showSessionForm)}>
					<Clock size={15} /> Log session
				</button>
				<button class="ghost" on:click={() => (showDeadlineForm = !showDeadlineForm)}>
					<CalendarCheck size={15} /> Add deadline
				</button>
				<button class="ghost" on:click={() => (showCourseForm = !showCourseForm)}>
					<Plus size={15} /> Add course
				</button>
			</div>
		</div>

		<!-- ── inline forms ───────────────────────────────────────────────────── -->
		{#if showCourseForm}
			<div class="form-panel">
				<h4>New course</h4>
				<div class="row">
					<input bind:value={courseForm.code} placeholder="Code (CS 143A)" />
					<input bind:value={courseForm.name} placeholder="Name (Operating Systems)" style="flex:2" />
				</div>
				<div class="row">
					<input bind:value={courseForm.term} placeholder="Term (Winter 2027)" />
					<label class="color-row">
						Color <input type="color" bind:value={courseForm.color} style="width:40px;height:30px;padding:2px" />
					</label>
				</div>
				<div class="row end">
					<button class="ghost" on:click={() => (showCourseForm = false)}>Cancel</button>
					<button class="primary" on:click={submitCourse} disabled={!courseForm.code || !courseForm.name || !courseForm.term}>Save</button>
				</div>
			</div>
		{/if}

		{#if showDeadlineForm}
			<div class="form-panel">
				<h4>New deadline</h4>
				<div class="row">
					<select bind:value={deadlineForm.course_id}>
						<option value="">— Course —</option>
						{#each data?.courses ?? [] as c}<option value={c.id}>{c.code} {c.name}</option>{/each}
					</select>
					<select bind:value={deadlineForm.kind}>
						<option value="hw">HW</option>
						<option value="exam">Exam</option>
						<option value="project">Project</option>
						<option value="quiz">Quiz</option>
					</select>
				</div>
				<div class="row">
					<input bind:value={deadlineForm.title} placeholder="Title" style="flex:2" />
					<input type="datetime-local" bind:value={deadlineForm.due} />
				</div>
				<div class="row">
					<input type="number" bind:value={deadlineForm.weight} placeholder="Weight % (optional)" min="0" max="100" />
					<div class="row end" style="flex:2">
						<button class="ghost" on:click={() => (showDeadlineForm = false)}>Cancel</button>
						<button class="primary" on:click={submitDeadline} disabled={!deadlineForm.course_id || !deadlineForm.title || !deadlineForm.due}>Save</button>
					</div>
				</div>
			</div>
		{/if}

		{#if showSessionForm}
			<div class="form-panel">
				<h4>Log study session</h4>
				<div class="row">
					<select bind:value={sessionForm.course_id}>
						<option value="">— Course —</option>
						{#each data?.courses ?? [] as c}<option value={c.id}>{c.code} {c.name}</option>{/each}
					</select>
					<input bind:value={sessionForm.topic} placeholder="Topic" style="flex:2" />
				</div>
				<div class="row">
					<label class="inline-label">Minutes
						<input type="number" bind:value={sessionForm.minutes} min="1" max="300" style="width:70px" />
					</label>
					<label class="inline-label">Confidence 1–5
						<input type="number" bind:value={sessionForm.confidence} min="1" max="5" style="width:50px" />
					</label>
					<input type="datetime-local" bind:value={sessionForm.start} title="Leave blank for now" />
				</div>
				<div class="row end">
					<button class="ghost" on:click={() => (showSessionForm = false)}>Cancel</button>
					<button class="primary" on:click={submitSession} disabled={!sessionForm.course_id || !sessionForm.topic || !sessionForm.minutes}>Save</button>
				</div>
			</div>
		{/if}

		<!-- ── two-column body ────────────────────────────────────────────────── -->
		<div class="grid">
			<!-- left: this week + spaced review -->
			<div class="col-left">
				<!-- this week's deadlines -->
				<section class="card">
					<h3><CalendarCheck size={16} /> This week</h3>
					{#if week.length === 0}
						<p class="muted">No upcoming deadlines in the next 7 days.</p>
					{:else}
						{#each week as d}
							{@const c = courseMap[d.course_id]}
							<div class="deadline-item {urgencyClass(d.due, d.done)}">
								<button
									class="check-btn"
									on:click={() => act(() => study.toggleDone(d.id, !d.done))}
									title={d.done ? 'Mark undone' : 'Mark done'}
								>
									{#if d.done}<CheckCircle size={16} />{:else}<Circle size={16} />{/if}
								</button>
								<div class="dl-main">
									<span class="dl-title" class:done-text={d.done}>{d.title}</span>
									{#if c}
										<span class="course-tag" style="--accent: {c.color}">{c.code}</span>
									{/if}
									{#if d.weight}
										<span class="muted small">{d.weight}%</span>
									{/if}
								</div>
								<div class="dl-meta">
									<span class="kind-badge" style="background:{study.KIND_COLOR[d.kind]}">{study.KIND_LABEL[d.kind]}</span>
									<span class="due-date {urgencyClass(d.due, d.done)}">{fmtDue(d.due)}</span>
								</div>
								<button class="icon" on:click={() => act(() => study.deleteDeadline(d.id))}><Trash2 size={13} /></button>
							</div>
						{/each}
					{/if}
				</section>

				<!-- spaced review -->
				<section class="card">
					<h3><Brain size={16} /> Spaced review</h3>
					<p class="muted small">Topics to revisit based on confidence and last session.</p>
					{#if reviewList.length === 0}
						<p class="muted">All topics are on track.</p>
					{:else}
						{#each reviewList as s}
							{@const c = courseMap[s.course_id]}
							<div class="review-item">
								<div class="conf-dot conf-{s.confidence}" title="Confidence {s.confidence}/5"></div>
								<div class="review-main">
									<span class="dl-title">{s.topic}</span>
									{#if c}<span class="course-tag" style="--accent: {c.color}">{c.code}</span>{/if}
								</div>
								<span class="muted small">{s.daysSince}d ago · {s.confidence}/5</span>
							</div>
						{/each}
					{/if}
				</section>
			</div>

			<!-- right: per-course cards -->
			<div class="col-right">
				{#if data?.courses?.length === 0}
					<section class="card empty-card">
						<BookOpen size={32} style="opacity:0.4" />
						<p class="muted">No courses yet. Add one above to get started.</p>
					</section>
				{/if}
				{#each data?.courses ?? [] as course}
					{@const dls = courseDeadlines(course.id)}
					{@const hrs = courseHours(course.id)}
					{@const weak = weakTopics(course.id)}
					{@const isOpen = expanded[course.id] !== false}
					<section class="card course-card">
						<div class="course-header" style="--accent: {course.color}">
							<div class="course-info">
								<div class="course-code">{course.code}</div>
								<div class="course-name">{course.name}</div>
								<div class="course-term muted small">{course.term}</div>
							</div>
							<div class="course-stats">
								<span class="stat">{dls.filter((d) => !d.done).length} pending</span>
								<span class="stat">{hrs.toFixed(1)}h studied</span>
								{#if weak.length > 0}
									<span class="stat warn">{weak.length} to review</span>
								{/if}
							</div>
							<div class="course-actions">
								<button
									class="primary small"
									on:click={() => openPrepModal(course)}
									title="Plan exam prep via HQ"
								>
									<Zap size={13} /> Prep
								</button>
								<button
									class="icon"
									on:click={() => (expanded[course.id] = !isOpen)}
									title={isOpen ? 'Collapse' : 'Expand'}
								>
									{#if isOpen}<ChevronUp size={16} />{:else}<ChevronDown size={16} />{/if}
								</button>
								<button class="icon" on:click={() => act(() => study.deleteCourse(course.id))} title="Delete course">
									<Trash2 size={14} />
								</button>
							</div>
						</div>

						{#if isOpen}
							<div class="course-deadlines">
								{#each dls as d}
									<div class="deadline-item {urgencyClass(d.due, d.done)}">
										<button class="check-btn" on:click={() => act(() => study.toggleDone(d.id, !d.done))}>
											{#if d.done}<CheckCircle size={15} />{:else}<Circle size={15} />{/if}
										</button>
										<span class="dl-title small" class:done-text={d.done}>{d.title}</span>
										<span class="kind-badge" style="background:{study.KIND_COLOR[d.kind]}">{study.KIND_LABEL[d.kind]}</span>
										<span class="due-date small {urgencyClass(d.due, d.done)}">{fmtDue(d.due)}</span>
										<button class="icon" on:click={() => act(() => study.deleteDeadline(d.id))}><Trash2 size={12} /></button>
									</div>
								{/each}
								{#if dls.length === 0}
									<p class="muted small">No deadlines for this course.</p>
								{/if}
							</div>
						{/if}
					</section>
				{/each}
			</div>
		</div>
	</div>

	<!-- ── exam prep modal ──────────────────────────────────────────────────── -->
	{#if prepCourse}
		<div class="overlay" on:click|self={() => (prepCourse = null)} role="presentation">
			<div class="modal">
				<div class="modal-head">
					<h3><Zap size={16} /> Plan exam prep: {prepCourse.code}</h3>
					<button class="icon" on:click={() => (prepCourse = null)}><X size={18} /></button>
				</div>
				<p class="muted small">
					Creates an HQ order (skill: produce) for an AI-generated study plan.
				</p>
				{#if prepExam}
					<p class="small"><strong>Exam:</strong> {prepExam.title} · {fmtDue(prepExam.due)}</p>
				{:else}
					<p class="muted small">No upcoming exam found — the plan will cover general prep.</p>
				{/if}
				<label class="field">
					<span>Weak topics (comma-separated)</span>
					<textarea bind:value={prepWeakTopics} rows="3" placeholder="e.g. virtual memory, semaphores, file systems"></textarea>
				</label>
				<div class="row end" style="margin-top:12px">
					<button class="ghost" on:click={() => (prepCourse = null)}>Cancel</button>
					<button class="primary" on:click={submitPrepOrder}>Send to HQ</button>
				</div>
			</div>
		</div>
	{/if}
{/if}

<style>
	/* ── page shell ── */
	.study {
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 0 40px 24px;
		box-sizing: border-box;
		gap: 14px;
		overflow-y: auto;
	}

	.topbar {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		flex-shrink: 0;
	}

	h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-size: 1.3rem;
		font-weight: 700;
	}

	.actions {
		display: flex;
		gap: 8px;
		margin-left: auto;
		flex-wrap: wrap;
	}

	.sign-in {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		height: 100%;
		color: var(--text-secondary);
	}

	.sign-in h2 {
		font-size: 1.5rem;
		color: var(--text-primary);
	}

	/* ── form panels ── */
	.form-panel {
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 16px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex-shrink: 0;
	}

	h4 {
		margin: 0;
		font-size: 0.85rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}

	.row {
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
	}

	.row > * { flex: 1; min-width: 0; }
	.row > button { flex: 0 0 auto; }
	.row.end { justify-content: flex-end; }
	.row.end > * { flex: 0 0 auto; }

	.inline-label {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		color: var(--text-secondary);
		white-space: nowrap;
		flex: 0 0 auto;
	}

	.color-row {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.85rem;
		flex: 0 0 auto;
	}

	input, textarea, select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 10px;
		padding: 8px 12px;
		font: inherit;
		font-size: 0.85rem;
		box-sizing: border-box;
		width: 100%;
	}

	input[type="color"] {
		padding: 2px;
		cursor: pointer;
	}

	textarea { resize: vertical; }

	select option { color: #222; }

	input::placeholder, textarea::placeholder { color: var(--text-faint); }

	/* ── two-column grid ── */
	.grid {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: 1fr 1.3fr;
		gap: 14px;
	}

	.col-left, .col-right {
		display: flex;
		flex-direction: column;
		gap: 14px;
		overflow-y: auto;
		min-height: 0;
	}

	/* ── cards ── */
	.card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 18px 20px;
		backdrop-filter: blur(10px);
		flex-shrink: 0;
	}

	.empty-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 32px;
		text-align: center;
	}

	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 12px;
		font-size: 1rem;
		font-weight: 600;
	}

	/* ── deadlines ── */
	.deadline-item {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 10px;
		margin-bottom: 5px;
		border: 1px solid transparent;
	}

	.deadline-item.urgent { background: rgba(255,80,80,0.12); border-color: rgba(255,80,80,0.2); }
	.deadline-item.soon   { background: rgba(255,180,0,0.1); }
	.deadline-item.overdue { background: rgba(255,50,50,0.18); border-color: rgba(255,50,50,0.3); }

	.dl-main {
		display: flex;
		align-items: center;
		gap: 6px;
		flex: 1;
		min-width: 0;
	}

	.dl-title {
		font-size: 0.88rem;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.dl-title.small { font-size: 0.82rem; }
	.done-text { opacity: 0.45; text-decoration: line-through; }

	.dl-meta {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}

	.kind-badge {
		font-size: 0.68rem;
		font-weight: 700;
		padding: 2px 7px;
		border-radius: 20px;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		white-space: nowrap;
	}

	.due-date {
		font-size: 0.78rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.due-date.urgent, .due-date.overdue { color: #ff7070; font-weight: 600; }
	.due-date.soon { color: #ffc040; }
	.due-date.small { font-size: 0.72rem; }

	.course-tag {
		font-size: 0.68rem;
		font-weight: 700;
		padding: 2px 7px;
		border-radius: 20px;
		background: color-mix(in srgb, var(--accent) 25%, transparent);
		color: color-mix(in srgb, var(--accent) 70%, var(--text-primary));
		white-space: nowrap;
		letter-spacing: 0.03em;
	}

	.check-btn {
		background: none;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		padding: 2px;
		display: flex;
		flex-shrink: 0;
	}

	.check-btn:hover { color: var(--text-primary); }

	/* ── spaced review ── */
	.review-item {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 7px 10px;
		border-radius: 10px;
		background: var(--surface-hover);
		margin-bottom: 5px;
	}

	.review-main {
		display: flex;
		align-items: center;
		gap: 6px;
		flex: 1;
		min-width: 0;
	}

	.conf-dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.conf-1 { background: #ff5050; }
	.conf-2 { background: #ff9040; }
	.conf-3 { background: #ffd040; }
	.conf-4 { background: #80d060; }
	.conf-5 { background: #40c090; }

	/* ── course cards ── */
	.course-card { padding: 0; overflow: hidden; }

	.course-header {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 16px 18px;
		border-left: 4px solid var(--accent);
	}

	.course-info { flex: 1; min-width: 0; }

	.course-code {
		font-size: 0.95rem;
		font-weight: 700;
		color: color-mix(in srgb, var(--accent) 70%, var(--text-primary));
	}

	.course-name {
		font-size: 0.88rem;
		font-weight: 500;
		margin-top: 2px;
	}

	.course-term { margin-top: 2px; }

	.course-stats {
		display: flex;
		flex-direction: column;
		gap: 3px;
		align-items: flex-end;
		flex-shrink: 0;
	}

	.stat {
		font-size: 0.75rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.stat.warn { color: #ffc040; }

	.course-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
	}

	.course-deadlines {
		padding: 0 16px 12px;
		border-top: 1px solid var(--border);
	}

	/* ── buttons ── */
	button { font: inherit; cursor: pointer; }

	.primary {
		background: white;
		color: var(--color-primary);
		border: none;
		border-radius: 10px;
		padding: 8px 14px;
		font-weight: 600;
		font-size: 0.85rem;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.primary.small {
		padding: 5px 10px;
		font-size: 0.78rem;
		border-radius: 8px;
	}

	.primary:disabled { opacity: 0.5; cursor: default; }

	.ghost {
		background: var(--surface-hover);
		border: 1px solid var(--border-strong);
		color: var(--text-secondary);
		border-radius: 10px;
		padding: 7px 12px;
		font-size: 0.82rem;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.ghost:hover { color: var(--text-primary); }

	.icon {
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 4px;
		border-radius: 6px;
		display: flex;
	}

	.icon:hover { color: var(--text-primary); background: var(--surface-hover); }

	/* ── modal ── */
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 200;
	}

	.modal {
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: 20px;
		padding: 24px;
		width: 460px;
		max-width: 95vw;
		backdrop-filter: blur(20px);
	}

	.modal-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 12px;
	}

	.modal-head h3 { margin: 0; }

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 10px;
	}

	.field span {
		font-size: 0.82rem;
		color: var(--text-secondary);
	}

	/* ── utilities ── */
	.muted { color: var(--text-secondary); }
	.small { font-size: 0.8rem; }
	.error { color: #ff7070; }

	/* ── mobile ── */
	@media (max-width: 768px) {
		.study { padding: 16px 16px 80px; }

		.grid {
			grid-template-columns: minmax(0, 1fr);
			overflow-y: visible;
			height: auto;
		}

		.col-left, .col-right {
			overflow-y: visible;
			height: auto;
			min-width: 0;
		}

		/* phone: deadline rows wrap instead of running off the right edge */
		.deadline-item { flex-wrap: wrap; }
		.dl-main { flex-wrap: wrap; min-width: 0; }
		.dl-meta { margin-left: auto; }
	}
</style>
