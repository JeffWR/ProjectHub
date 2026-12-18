<script>
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as proj from '$lib/projects';
	import { ago } from '$lib/hq';
	import {
		FolderOpen,
		Plus,
		Search,
		X,
		Trash2,
		ExternalLink,
		BookOpen,
		Tag,
		ChevronRight,
		Edit2,
		Save,
		GitBranch,
		GitCommitHorizontal,
		GitPullRequest,
		AlertCircle,
		Clock
	} from 'lucide-svelte';
	import { fetchRepoActivity } from '$lib/github';

	let data = null;
	let loading = false;
	let loadError = '';

	let selectedProject = null;
	let searchTerm = '';
	let areaFilter = '';
	let noteSearch = '';

	let showNewProject = false;
	let editingProject = null;
	let projectForm = {
		name: '',
		area: 'personal',
		status: 'active',
		goal: '',
		repo_url: '',
		next_milestone: '',
		due: ''
	};

	let showNewNote = false;
	let noteForm = { title: '', body_md: '', source_url: '', tags: '', project_id: '' };

	const STATUS_LABEL = proj.STATUS_LABEL;
	const AREA_LABEL = proj.AREA_LABEL;
	const AREA_COLOR = proj.AREA_COLOR;

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await proj.loadAll();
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

	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
			await refresh();
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	function openNewProject() {
		editingProject = null;
		projectForm = {
			name: '',
			area: 'personal',
			status: 'active',
			goal: '',
			repo_url: '',
			next_milestone: '',
			due: ''
		};
		showNewProject = true;
	}

	function openEditProject(p) {
		editingProject = p;
		projectForm = {
			name: p.name,
			area: p.area,
			status: p.status,
			goal: p.goal ?? '',
			repo_url: p.repo_url ?? '',
			next_milestone: p.next_milestone ?? '',
			due: p.due ?? ''
		};
		showNewProject = true;
	}

	async function submitProject() {
		if (!projectForm.name.trim()) return;
		const payload = {
			name: projectForm.name.trim(),
			area: projectForm.area,
			status: projectForm.status,
			goal: projectForm.goal.trim() || null,
			repo_url: projectForm.repo_url.trim() || null,
			next_milestone: projectForm.next_milestone.trim() || null,
			due: projectForm.due || null
		};
		if (editingProject) {
			await act(() => proj.updateProject(editingProject.id, payload), 'Project updated');
			if (selectedProject?.id === editingProject.id) {
				selectedProject = { ...selectedProject, ...payload };
			}
		} else {
			await act(() => proj.addProject(payload), 'Project added');
		}
		showNewProject = false;
	}

	async function saveNote() {
		if (!noteForm.title.trim()) return;
		const payload = {
			title: noteForm.title.trim(),
			body_md: noteForm.body_md.trim(),
			source_url: noteForm.source_url.trim() || null,
			tags: noteForm.tags
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean),
			project_id: noteForm.project_id || null
		};
		await act(() => proj.addNote(payload), 'Note saved');
		showNewNote = false;
		noteForm = { title: '', body_md: '', source_url: '', tags: '', project_id: '' };
	}

	async function saveReport(report) {
		const pid = selectedProject?.id ?? null;
		await act(() => proj.saveReportAsNote(report, pid), 'Saved as research note');
	}

	$: filteredProjects = (data?.projects ?? []).filter((p) => {
		const matchArea = !areaFilter || p.area === areaFilter;
		const matchSearch =
			!searchTerm ||
			p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
			(p.goal ?? '').toLowerCase().includes(searchTerm.toLowerCase());
		return matchArea && matchSearch;
	});

	$: projectOrders = selectedProject
		? (data?.orders ?? []).filter((o) => o.project_id === selectedProject.id)
		: [];

	$: projectReports = selectedProject
		? (data?.reports ?? []).filter((r) =>
				projectOrders.some((o) => o.id === r.order_id)
			)
		: [];

	$: savedNoteIds = new Set((data?.notes ?? []).map((n) => n.from_report_id).filter(Boolean));

	$: filteredNotes = (data?.notes ?? []).filter((n) => {
		if (!noteSearch) return true;
		const q = noteSearch.toLowerCase();
		return (
			n.title.toLowerCase().includes(q) ||
			n.body_md.toLowerCase().includes(q) ||
			n.tags.some((t) => t.toLowerCase().includes(q))
		);
	});

	$: unsavedReports = (data?.reports ?? []).filter((r) => !savedNoteIds.has(r.id));

	const STATUS_ORDER = { active: 0, paused: 1, done: 2, shelved: 3 };
	$: sortedProjects = [...filteredProjects].sort(
		(a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
	);

	// ── GitHub activity ──
	let ghData = null;
	let ghLoading = false;
	let ghLoadedId = null;

	$: if (selectedProject && selectedProject.id !== ghLoadedId) {
		ghLoadedId = selectedProject.id;
		if (selectedProject.repo_url) {
			loadGithub(selectedProject.repo_url);
		} else {
			ghData = null;
			ghLoading = false;
		}
	}
	$: if (!selectedProject) {
		ghData = null;
		ghLoading = false;
		ghLoadedId = null;
	}

	async function loadGithub(url) {
		ghLoading = true;
		ghData = null;
		ghData = await fetchRepoActivity(url);
		ghLoading = false;
	}
</script>

{#if !$user}
	<div class="center">
		<p>Sign in to view your projects.</p>
	</div>
{:else if loadError}
	<div class="center">
		<p class="error">{loadError}</p>
		{#if loadError.includes('does not exist')}
			<p class="muted">Run <code>supabase-projects.sql</code> in the Supabase SQL editor, then reload.</p>
		{/if}
	</div>
{:else if !data}
	<div class="center"><p>Loading projects…</p></div>
{:else if data.private}
	<div class="center">
		<p>Projects is private to listed owners.</p>
	</div>
{:else}
	<div class="projects">
		<!-- TOP BAR -->
		<header class="topbar">
			<div class="search-wrap">
				<Search size={16} />
				<input class="search" placeholder="Search projects…" bind:value={searchTerm} />
			</div>
			<div class="area-filters">
				<button
					class="chip {!areaFilter ? 'active' : ''}"
					on:click={() => (areaFilter = '')}>All</button
				>
				{#each proj.AREAS as a}
					<button
						class="chip {areaFilter === a ? 'active' : ''}"
						style="--dot: {AREA_COLOR[a]}"
						on:click={() => (areaFilter = areaFilter === a ? '' : a)}
					><span class="dot"></span>{AREA_LABEL[a]}</button
					>
				{/each}
			</div>
			<button class="primary sm" on:click={openNewProject}><Plus size={16} /> New project</button>
		</header>

		<div class="body">
			<!-- LEFT: project cards -->
			<div class="left-panel">
				{#if sortedProjects.length === 0}
					<div class="empty">
						<FolderOpen size={32} />
						<p>{searchTerm || areaFilter ? 'No matching projects.' : 'No projects yet. Add one!'}</p>
					</div>
				{:else}
					<div class="cards">
						{#each sortedProjects as p (p.id)}
							<div
								class="card {selectedProject?.id === p.id ? 'selected' : ''} {p.status}"
								role="button"
								tabindex="0"
								on:click={() => (selectedProject = selectedProject?.id === p.id ? null : p)}
								on:keypress={(e) => e.key === 'Enter' && (selectedProject = selectedProject?.id === p.id ? null : p)}
							>
								<div class="card-top">
									<span class="area-badge" style="background: {AREA_COLOR[p.area]}22; color: {AREA_COLOR[p.area]}">
										<span class="dot" style="background:{AREA_COLOR[p.area]}"></span>
										{AREA_LABEL[p.area]}
									</span>
									<span class="status-badge {p.status}">{STATUS_LABEL[p.status]}</span>
									<div class="card-actions">
										<button
											class="icon"
											title="Edit"
											on:click|stopPropagation={() => openEditProject(p)}
										><Edit2 size={14} /></button>
										<button
											class="icon danger"
											title="Delete"
											on:click|stopPropagation={() =>
												act(() => proj.deleteProject(p.id), 'Project deleted')}
										><Trash2 size={14} /></button>
									</div>
								</div>
								<h4 class="card-name">{p.name}</h4>
								{#if p.goal}
									<p class="card-goal">{p.goal}</p>
								{/if}
								{#if p.next_milestone}
									<div class="milestone">
										<ChevronRight size={14} />
										<span>{p.next_milestone}</span>
									</div>
								{/if}
								<div class="card-foot">
									{#if p.due}
										<span class="due"><Clock size={12} /> {proj.formatDate(p.due)}</span>
									{/if}
									{#if p.repo_url}
										<a
											class="repo-link"
											href={p.repo_url}
											target="_blank"
											rel="noopener noreferrer"
											on:click|stopPropagation
										><GitBranch size={12} /> repo</a>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- RIGHT: detail or research library -->
			<div class="right-panel">
				{#if selectedProject}
					<!-- PROJECT DETAIL -->
					<div class="detail">
						<div class="detail-head">
							<h3>
								<span class="dot-lg" style="background:{AREA_COLOR[selectedProject.area]}"></span>
								{selectedProject.name}
							</h3>
							<button class="icon" on:click={() => (selectedProject = null)}><X size={18} /></button>
						</div>

						{#if selectedProject.goal}
							<p class="detail-goal">{selectedProject.goal}</p>
						{/if}

						{#if selectedProject.next_milestone}
							<div class="detail-row">
								<ChevronRight size={14} />
								<span>{selectedProject.next_milestone}</span>
							</div>
						{/if}

						<div class="detail-meta">
							{#if selectedProject.due}
								<span><Clock size={12} /> Due {proj.formatDate(selectedProject.due)}</span>
							{/if}
							{#if selectedProject.repo_url}
								<a href={selectedProject.repo_url} target="_blank" rel="noopener noreferrer">
									<GitBranch size={12} /> repo <ExternalLink size={11} />
								</a>
							{/if}
						</div>

						<!-- GITHUB ACTIVITY -->
						{#if selectedProject.repo_url}
							<div class="gh-section">
								<h4 class="section-label"><GitBranch size={12} /> GitHub Activity</h4>

								{#if ghLoading}
									<p class="muted small">Loading activity…</p>
								{:else if ghData?.rateLimited}
									<div class="gh-notice">
										<AlertCircle size={13} />
										GitHub API rate limited — cached results shown when available.
									</div>
								{:else if ghData?.error}
									<div class="gh-notice">
										<AlertCircle size={13} />
										{ghData.error}
									</div>
								{:else if ghData}
									{#if ghData.commits.length}
										<div class="gh-block">
											<div class="gh-sublabel"><GitCommitHorizontal size={11} /> Recent commits</div>
											{#each ghData.commits as c (c.sha)}
												<div class="gh-row">
													<a class="sha" href={c.url} target="_blank" rel="noopener noreferrer">{c.sha}</a>
													<span class="gh-msg">{c.message}</span>
													<span class="gh-when">{ago(c.date)}</span>
												</div>
											{/each}
										</div>
									{/if}

									{#if ghData.prs.length}
										<div class="gh-block">
											<div class="gh-sublabel"><GitPullRequest size={11} /> Open PRs ({ghData.prs.length})</div>
											{#each ghData.prs as p (p.number)}
												<div class="gh-row">
													<span class="sha">#{p.number}</span>
													<a class="gh-msg" href={p.url} target="_blank" rel="noopener noreferrer">{p.title}</a>
													<span class="gh-when">{p.author}</span>
												</div>
											{/each}
										</div>
									{/if}

									{#if ghData.overnightBranches.length}
										<div class="gh-block">
											<div class="gh-sublabel"><GitBranch size={11} /> overnight/* branches ({ghData.overnightBranches.length})</div>
											{#each ghData.overnightBranches as b (b.name)}
												<div class="gh-row">
													<a class="gh-branch" href={b.url} target="_blank" rel="noopener noreferrer">{b.name}</a>
													<span class="sha">{b.sha}</span>
												</div>
											{/each}
										</div>
									{/if}

									{#if !ghData.commits.length && !ghData.prs.length && !ghData.overnightBranches.length}
										<p class="muted small">No recent activity found.</p>
									{/if}
								{/if}
							</div>
						{/if}

						<h4 class="section-label">HQ Orders ({projectOrders.length})</h4>
						{#if projectOrders.length === 0}
							<p class="muted small">No orders linked to this project.</p>
							<p class="muted small">Tag an order with this project from the <a href="/hq">HQ</a> page (after running the SQL).</p>
						{:else}
							{#each projectOrders as o (o.id)}
								<div class="item">
									<span class="badge {o.status}">{o.status}</span>
									<div class="item-body">
										<strong>{o.title}</strong>
										{#if o.summary}<span class="small muted">{o.summary}</span>{/if}
										<span class="small muted">{ago(o.finished_at ?? o.created_at)}</span>
									</div>
								</div>
							{/each}
						{/if}

						<h4 class="section-label">Reports ({projectReports.length})</h4>
						{#if projectReports.length === 0}
							<p class="muted small">No reports yet for orders in this project.</p>
						{:else}
							{#each projectReports as r (r.id)}
								<div class="item">
									<div class="item-body">
										<strong>{r.title}</strong>
										<span class="small muted">{ago(r.created_at)}</span>
									</div>
									{#if !savedNoteIds.has(r.id)}
										<button class="ghost sm" on:click={() => saveReport(r)}
											><BookOpen size={13} /> Save note</button
										>
									{:else}
										<span class="saved-tag">saved</span>
									{/if}
								</div>
							{/each}
						{/if}
					</div>
				{:else}
					<!-- RESEARCH LIBRARY -->
					<div class="library">
						<div class="lib-head">
							<h3><BookOpen size={18} /> Research Library</h3>
							<button class="primary sm" on:click={() => (showNewNote = true)}
								><Plus size={15} /> Add note</button
							>
						</div>

						<div class="search-wrap">
							<Search size={15} />
							<input class="search" placeholder="Search notes…" bind:value={noteSearch} />
						</div>

						{#if filteredNotes.length > 0}
							<h4 class="section-label">Saved notes ({filteredNotes.length})</h4>
							{#each filteredNotes as n (n.id)}
								<div class="note-item">
									<div class="note-top">
										<strong>{n.title}</strong>
										<button
											class="icon"
											on:click={() => act(() => proj.deleteNote(n.id), 'Note deleted')}
										><Trash2 size={13} /></button>
									</div>
									{#if n.tags.length}
										<div class="tags">
											{#each n.tags as t}<span class="tag"><Tag size={11} />{t}</span>{/each}
										</div>
									{/if}
									{#if n.body_md}
										<p class="note-body">{n.body_md.slice(0, 200)}{n.body_md.length > 200 ? '…' : ''}</p>
									{/if}
									<div class="note-foot">
										{#if n.project_id}
											<span class="muted small">
												{(data.projects ?? []).find((p) => p.id === n.project_id)?.name ?? 'project'}
											</span>
										{/if}
										{#if n.source_url}
											<a href={n.source_url} target="_blank" rel="noopener noreferrer" class="source-link">
												<ExternalLink size={12} /> source
											</a>
										{/if}
										<span class="muted small ml-auto">{ago(n.created_at)}</span>
									</div>
								</div>
							{/each}
						{/if}

						{#if unsavedReports.length > 0}
							<h4 class="section-label">Recent HQ reports — save as note</h4>
							{#each unsavedReports.slice(0, 15) as r (r.id)}
								<div class="item">
									<div class="item-body">
										<strong>{r.title}</strong>
										<span class="small muted">{ago(r.created_at)}</span>
									</div>
									<button class="ghost sm" on:click={() => saveReport(r)}
										><BookOpen size={13} /> Save</button
									>
								</div>
							{/each}
						{/if}

						{#if filteredNotes.length === 0 && unsavedReports.length === 0}
							<div class="empty">
								<BookOpen size={28} />
								<p>No research notes yet. Save an HQ report or add a note.</p>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- NEW / EDIT PROJECT MODAL -->
	{#if showNewProject}
		<div class="overlay" on:click|self={() => (showNewProject = false)} role="presentation">
			<div class="modal">
				<div class="modal-head">
					<h3>{editingProject ? 'Edit project' : 'New project'}</h3>
					<button class="icon" on:click={() => (showNewProject = false)}><X size={18} /></button>
				</div>
				<form on:submit|preventDefault={submitProject} class="form">
					<input placeholder="Project name *" bind:value={projectForm.name} required />
					<div class="row">
						<select bind:value={projectForm.area}>
							{#each proj.AREAS as a}
								<option value={a}>{AREA_LABEL[a]}</option>
							{/each}
						</select>
						<select bind:value={projectForm.status}>
							{#each proj.STATUSES as s}
								<option value={s}>{STATUS_LABEL[s]}</option>
							{/each}
						</select>
					</div>
					<textarea rows="2" placeholder="Goal / what success looks like" bind:value={projectForm.goal}></textarea>
					<input placeholder="Next milestone" bind:value={projectForm.next_milestone} />
					<div class="row">
						<input type="date" bind:value={projectForm.due} title="Due date" />
						<input placeholder="Repo URL (optional)" bind:value={projectForm.repo_url} />
					</div>
					<div class="row">
						<button class="primary" type="submit" disabled={!projectForm.name.trim()}>
							<Save size={15} /> {editingProject ? 'Save changes' : 'Add project'}
						</button>
						<button type="button" class="ghost" on:click={() => (showNewProject = false)}>Cancel</button>
					</div>
				</form>
			</div>
		</div>
	{/if}

	<!-- NEW NOTE MODAL -->
	{#if showNewNote}
		<div class="overlay" on:click|self={() => (showNewNote = false)} role="presentation">
			<div class="modal">
				<div class="modal-head">
					<h3>Add research note</h3>
					<button class="icon" on:click={() => (showNewNote = false)}><X size={18} /></button>
				</div>
				<form on:submit|preventDefault={saveNote} class="form">
					<input placeholder="Title *" bind:value={noteForm.title} required />
					<textarea rows="5" placeholder="Notes (markdown)" bind:value={noteForm.body_md}></textarea>
					<input placeholder="Source URL (optional)" bind:value={noteForm.source_url} />
					<input placeholder="Tags, comma-separated" bind:value={noteForm.tags} />
					<select bind:value={noteForm.project_id}>
						<option value="">No project</option>
						{#each data.projects as p}
							<option value={p.id}>{p.name}</option>
						{/each}
					</select>
					<div class="row">
						<button class="primary" type="submit" disabled={!noteForm.title.trim()}>
							<Save size={15} /> Save note
						</button>
						<button type="button" class="ghost" on:click={() => (showNewNote = false)}>Cancel</button>
					</div>
				</form>
			</div>
		</div>
	{/if}
{/if}

<style>
	.center {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 100%;
		gap: 8px;
		color: var(--text-secondary);
	}
	.error {
		color: #ff5050;
	}

	.projects {
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 0 40px 24px;
		box-sizing: border-box;
		gap: 14px;
	}

	/* ── TOP BAR ── */
	.topbar {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.search-wrap {
		display: flex;
		align-items: center;
		gap: 8px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 7px 12px;
		color: var(--text-secondary);
	}
	.search {
		background: none;
		border: none;
		color: var(--text-primary);
		font: inherit;
		font-size: 0.85rem;
		outline: none;
		width: 180px;
	}
	.search::placeholder {
		color: var(--text-faint);
	}
	.area-filters {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		flex: 1;
	}
	.chip {
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text-secondary);
		border-radius: 20px;
		padding: 5px 12px;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 6px;
		transition: 0.15s;
	}
	.chip.active {
		background: white;
		color: var(--color-primary);
		border-color: white;
		font-weight: 600;
	}
	.chip:hover:not(.active) {
		background: var(--surface-hover);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--dot, currentColor);
		flex-shrink: 0;
	}

	/* ── BODY SPLIT ── */
	.body {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: 1fr 1.1fr;
		gap: 16px;
	}
	.left-panel,
	.right-panel {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 20px;
		padding: 20px;
		backdrop-filter: blur(10px);
		overflow-y: auto;
		min-height: 0;
	}

	/* ── PROJECT CARDS ── */
	.cards {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
	}
	.card {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 14px;
		cursor: pointer;
		transition: 0.15s;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.card:hover {
		background: var(--surface-hover);
		border-color: var(--border-strong);
	}
	.card.selected {
		border-color: white;
		background: var(--surface-hover);
	}
	.card.done,
	.card.shelved {
		opacity: 0.65;
	}
	.card-top {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.card-actions {
		margin-left: auto;
		display: flex;
		gap: 2px;
		opacity: 0;
		transition: opacity 0.15s;
	}
	.card:hover .card-actions {
		opacity: 1;
	}
	.area-badge {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 0.7rem;
		padding: 2px 8px;
		border-radius: 20px;
		font-weight: 600;
	}
	.status-badge {
		font-size: 0.68rem;
		padding: 2px 7px;
		border-radius: 20px;
		background: var(--surface-hover);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.status-badge.active {
		background: rgba(110, 231, 160, 0.25);
		color: #6ee7a0;
	}
	.status-badge.paused {
		background: rgba(255, 196, 0, 0.25);
		color: #ffc400;
	}
	.status-badge.done {
		background: rgba(110, 231, 160, 0.15);
	}
	.card-name {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.card-goal {
		margin: 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.milestone {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}
	.card-foot {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-top: 2px;
	}
	.due,
	.repo-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.75rem;
		color: var(--text-muted);
	}
	.repo-link {
		color: var(--text-secondary);
		text-decoration: none;
	}
	.repo-link:hover {
		color: var(--text-primary);
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 180px;
		gap: 10px;
		color: var(--text-muted);
		font-size: 0.88rem;
	}

	/* ── DETAIL PANEL ── */
	.detail {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.detail-head {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 4px;
	}
	.detail-head h3 {
		flex: 1;
		margin: 0;
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 1rem;
	}
	.dot-lg {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.detail-goal {
		margin: 0;
		color: var(--text-secondary);
		font-size: 0.88rem;
	}
	.detail-row {
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--text-secondary);
		font-size: 0.85rem;
	}
	.detail-meta {
		display: flex;
		align-items: center;
		gap: 14px;
		font-size: 0.8rem;
		color: var(--text-muted);
		flex-wrap: wrap;
	}
	.detail-meta a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--text-secondary);
		text-decoration: none;
	}
	.detail-meta a:hover {
		color: var(--text-primary);
	}

	.section-label {
		margin: 16px 0 6px;
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--text-muted);
	}

	.item {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 9px 12px;
		border-radius: 10px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		margin-bottom: 6px;
	}
	.item-body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 0.85rem;
	}

	.badge {
		align-self: flex-start;
		flex-shrink: 0;
		font-size: 0.65rem;
		padding: 2px 7px;
		border-radius: 20px;
		background: var(--surface-hover);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		margin-top: 2px;
	}
	.badge.running,
	.badge.claimed {
		background: rgba(110, 231, 160, 0.3);
	}
	.badge.done {
		background: rgba(110, 231, 160, 0.18);
	}
	.badge.failed {
		background: rgba(255, 80, 80, 0.35);
	}
	.saved-tag {
		font-size: 0.72rem;
		color: #6ee7a0;
		align-self: center;
		flex-shrink: 0;
	}

	/* ── RESEARCH LIBRARY ── */
	.library {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.lib-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.lib-head h3 {
		flex: 1;
		margin: 0;
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 1rem;
	}

	.note-item {
		background: var(--input-bg);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-bottom: 8px;
	}
	.note-top {
		display: flex;
		align-items: flex-start;
		gap: 6px;
	}
	.note-top strong {
		flex: 1;
		font-size: 0.88rem;
	}
	.tags {
		display: flex;
		gap: 5px;
		flex-wrap: wrap;
	}
	.tag {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.72rem;
		padding: 2px 8px;
		border-radius: 20px;
		background: var(--surface-hover);
		color: var(--text-secondary);
	}
	.note-body {
		margin: 0;
		font-size: 0.8rem;
		color: var(--text-secondary);
		line-height: 1.5;
	}
	.note-foot {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 0.75rem;
	}
	.source-link {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--text-secondary);
		text-decoration: none;
	}
	.source-link:hover {
		color: var(--text-primary);
	}
	.ml-auto {
		margin-left: auto;
	}

	/* ── GITHUB ACTIVITY ── */
	.gh-section {
		border-top: 1px solid var(--border);
		padding-top: 4px;
	}
	.gh-block {
		margin-bottom: 10px;
	}
	.gh-sublabel {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 0.72rem;
		color: var(--text-muted);
		margin-bottom: 4px;
	}
	.gh-row {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 4px 0;
		border-bottom: 1px solid var(--border);
		overflow: hidden;
	}
	.gh-row:last-child {
		border-bottom: none;
	}
	.sha {
		font-family: 'Courier New', monospace;
		font-size: 0.7rem;
		color: var(--text-muted);
		background: var(--input-bg);
		padding: 1px 5px;
		border-radius: 4px;
		flex-shrink: 0;
		text-decoration: none;
		white-space: nowrap;
	}
	.sha:hover {
		color: var(--text-primary);
	}
	.gh-msg {
		flex: 1;
		font-size: 0.8rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text-secondary);
		text-decoration: none;
	}
	.gh-msg:hover {
		color: var(--text-primary);
	}
	.gh-when {
		font-size: 0.72rem;
		color: var(--text-muted);
		flex-shrink: 0;
	}
	.gh-branch {
		flex: 1;
		font-size: 0.78rem;
		font-family: 'Courier New', monospace;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text-secondary);
		text-decoration: none;
	}
	.gh-branch:hover {
		color: var(--text-primary);
	}
	.gh-notice {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8rem;
		color: var(--text-muted);
		padding: 6px 0;
	}

	/* ── SHARED BUTTONS ── */
	button {
		font: inherit;
		cursor: pointer;
	}
	.primary {
		background: white;
		color: var(--color-primary);
		border: none;
		border-radius: 10px;
		padding: 9px 14px;
		font-weight: 600;
		font-size: 0.85rem;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		justify-content: center;
	}
	.primary.sm {
		padding: 6px 12px;
		font-size: 0.8rem;
	}
	.primary:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.ghost {
		background: none;
		border: 1px dashed var(--border-strong);
		color: var(--text-secondary);
		border-radius: 10px;
		padding: 8px 12px;
		font-size: 0.85rem;
	}
	.ghost.sm {
		padding: 5px 10px;
		font-size: 0.78rem;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		flex-shrink: 0;
		border-radius: 8px;
	}
	.icon {
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 4px;
		border-radius: 6px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}
	.icon:hover {
		color: var(--text-primary);
		background: var(--surface-hover);
	}
	.icon.danger:hover {
		color: #ff5050;
	}

	/* ── FORM SHARED ── */
	.form {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.row {
		display: flex;
		gap: 8px;
	}
	.row > * {
		flex: 1;
		min-width: 0;
	}
	.row > button {
		flex: 0 0 auto;
	}
	input,
	textarea,
	select {
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text-primary);
		border-radius: 10px;
		padding: 9px 12px;
		font: inherit;
		font-size: 0.85rem;
		box-sizing: border-box;
		width: 100%;
	}
	textarea {
		resize: vertical;
	}
	select option {
		color: #222;
	}
	input::placeholder,
	textarea::placeholder {
		color: var(--text-faint);
	}

	/* ── MODAL / OVERLAY ── */
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.55);
		backdrop-filter: blur(4px);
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
		max-width: 90vw;
		max-height: 85vh;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.modal-head {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.modal-head h3 {
		flex: 1;
		margin: 0;
		font-size: 1rem;
	}

	/* ── SHARED TEXT ── */
	.muted {
		color: var(--text-muted);
	}
	.small {
		font-size: 0.8rem;
	}
	code {
		background: var(--input-bg);
		border-radius: 4px;
		padding: 1px 6px;
		font-size: 0.85em;
	}
	a {
		color: var(--text-secondary);
		text-decoration: none;
	}
	a:hover {
		color: var(--text-primary);
	}

	/* ── MOBILE ── */
	@media (max-width: 768px) {
		.projects {
			padding: 16px 16px 24px;
			height: auto;
		}
		.body {
			grid-template-columns: 1fr;
			height: auto;
		}
		.left-panel,
		.right-panel {
			overflow-y: visible;
			min-height: 200px;
		}
		.cards {
			grid-template-columns: 1fr;
		}
		.area-filters {
			display: none;
		}
	}
</style>
