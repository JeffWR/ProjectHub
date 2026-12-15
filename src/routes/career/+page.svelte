<script>
	import { onMount } from 'svelte';
	import { user } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import * as career from '$lib/career';
	import * as hq from '$lib/hq';
	import {
		Briefcase,
		FileText,
		Users,
		Plus,
		Pencil,
		Trash2,
		X,
		ChevronRight,
		ChevronLeft,
		Star,
		ExternalLink,
		Send,
		Calendar,
		AlertCircle
	} from 'lucide-svelte';

	let data = null;
	let loading = false;
	let loadError = '';

	// Active tab
	let tab = 'jobs'; // 'jobs' | 'resumes' | 'contacts'

	// ── job form ──────────────────────────────────────────────────────────────
	let showJobForm = false;
	let editingJob = null;
	let jobForm = emptyJob();

	function emptyJob() {
		return { company: '', role: '', url: '', location: '', stage: 'saved',
			applied_on: '', next_step: '', next_step_on: '', notes: '', salary: '' };
	}

	function openJobForm(job = null) {
		editingJob = job;
		jobForm = job
			? { company: job.company, role: job.role, url: job.url ?? '',
				location: job.location ?? '', stage: job.stage,
				applied_on: job.applied_on ?? '', next_step: job.next_step ?? '',
				next_step_on: job.next_step_on ?? '', notes: job.notes ?? '',
				salary: job.salary ?? '' }
			: emptyJob();
		showJobForm = true;
	}

	async function submitJob() {
		if (!jobForm.company.trim() || !jobForm.role.trim()) return;
		const payload = {
			company: jobForm.company.trim(),
			role: jobForm.role.trim(),
			url: jobForm.url.trim() || null,
			location: jobForm.location.trim() || null,
			stage: jobForm.stage,
			applied_on: jobForm.applied_on || null,
			next_step: jobForm.next_step.trim() || null,
			next_step_on: jobForm.next_step_on || null,
			notes: jobForm.notes.trim(),
			salary: jobForm.salary.trim() || null
		};
		await act(async () => {
			if (editingJob) {
				const updated = await career.updateJob(editingJob.id, payload);
				data.jobs = data.jobs.map(j => j.id === editingJob.id ? updated : j);
			} else {
				const added = await career.addJob(payload);
				data.jobs = [added, ...data.jobs];
			}
			showJobForm = false;
		}, editingJob ? 'Job updated' : 'Job added');
	}

	async function moveStage(job, dir) {
		const idx = career.STAGES.indexOf(job.stage);
		const next = career.STAGES[idx + dir];
		if (!next) return;
		await act(async () => {
			const updated = await career.setJobStage(job.id, next);
			data.jobs = data.jobs.map(j => j.id === job.id ? updated : j);
		});
	}

	async function deleteJob(job) {
		if (!confirm(`Delete ${job.company} — ${job.role}?`)) return;
		await act(async () => {
			await career.deleteJob(job.id);
			data.jobs = data.jobs.filter(j => j.id !== job.id);
		}, 'Job deleted');
	}

	// ── resume form ───────────────────────────────────────────────────────────
	let showResumeForm = false;
	let editingResume = null;
	let resumeForm = { name: '', body_md: '', is_base: false };
	let tailorJob = null;   // job selected for "Tailor for this job"
	let showTailorPicker = false;

	function openResumeForm(r = null) {
		editingResume = r;
		resumeForm = r
			? { name: r.name, body_md: r.body_md, is_base: r.is_base }
			: { name: '', body_md: '', is_base: false };
		showResumeForm = true;
	}

	async function submitResume() {
		if (!resumeForm.name.trim()) return;
		await act(async () => {
			if (editingResume) {
				const updated = await career.updateResume(editingResume.id, {
					name: resumeForm.name.trim(),
					body_md: resumeForm.body_md
				});
				data.resumes = data.resumes.map(r => r.id === editingResume.id ? updated : r);
			} else {
				const added = await career.addResume({
					name: resumeForm.name.trim(),
					body_md: resumeForm.body_md,
					is_base: resumeForm.is_base
				});
				data.resumes = [...data.resumes, added];
			}
			showResumeForm = false;
		}, editingResume ? 'Resume saved' : 'Resume added');
	}

	async function setBase(r) {
		await act(async () => {
			await career.setBaseResume(r.id);
			data.resumes = data.resumes.map(res => ({ ...res, is_base: res.id === r.id }));
		}, 'Base resume set');
	}

	async function deleteResume(r) {
		if (!confirm(`Delete resume "${r.name}"?`)) return;
		await act(async () => {
			await career.deleteResume(r.id);
			data.resumes = data.resumes.filter(res => res.id !== r.id);
		}, 'Resume deleted');
	}

	function openTailorPicker(r) {
		tailorJob = null;
		showTailorPicker = true;
		// store which resume we're tailoring
		editingResume = r;
	}

	async function submitTailor() {
		if (!tailorJob) return;
		const resume = editingResume;
		const job = tailorJob;
		await act(async () => {
			await hq.addOrder({
				title: `Tailor resume for ${job.role} @ ${job.company}`,
				instructions: `Tailor the following base resume for the ${job.role} position at ${job.company}.${job.url ? '\nJob URL: ' + job.url : ''}${job.notes ? '\nJob notes: ' + job.notes : ''}\n\n--- BASE RESUME ---\n${resume.body_md}`,
				skill: 'produce',
				priority: 2,
				run_after: new Date().toISOString()
			});
			showTailorPicker = false;
			tailorJob = null;
			editingResume = null;
		}, 'Tailor order sent to HQ');
	}

	// ── contact form ──────────────────────────────────────────────────────────
	let showContactForm = false;
	let editingContact = null;
	let contactForm = emptyContact();

	function emptyContact() {
		return { name: '', company: '', role: '', email: '', last_contact: '',
			next_followup: '', notes: '' };
	}

	function openContactForm(c = null) {
		editingContact = c;
		contactForm = c
			? { name: c.name, company: c.company ?? '', role: c.role ?? '',
				email: c.email ?? '', last_contact: c.last_contact ?? '',
				next_followup: c.next_followup ?? '', notes: c.notes ?? '' }
			: emptyContact();
		showContactForm = true;
	}

	async function submitContact() {
		if (!contactForm.name.trim()) return;
		const payload = {
			name: contactForm.name.trim(),
			company: contactForm.company.trim() || null,
			role: contactForm.role.trim() || null,
			email: contactForm.email.trim() || null,
			last_contact: contactForm.last_contact || null,
			next_followup: contactForm.next_followup || null,
			notes: contactForm.notes.trim()
		};
		await act(async () => {
			if (editingContact) {
				const updated = await career.updateContact(editingContact.id, payload);
				data.contacts = data.contacts.map(c => c.id === editingContact.id ? updated : c);
			} else {
				const added = await career.addContact(payload);
				data.contacts = [added, ...data.contacts];
			}
			showContactForm = false;
		}, editingContact ? 'Contact updated' : 'Contact added');
	}

	async function deleteContact(c) {
		if (!confirm(`Delete contact ${c.name}?`)) return;
		await act(async () => {
			await career.deleteContact(c.id);
			data.contacts = data.contacts.filter(con => con.id !== c.id);
		}, 'Contact deleted');
	}

	// ── shared ────────────────────────────────────────────────────────────────
	async function act(fn, ok) {
		try {
			await fn();
			if (ok) addToast(ok, 'success');
		} catch (e) {
			addToast(e.message, 'error');
		}
	}

	async function refresh() {
		if (!$user) return;
		loading = true;
		try {
			data = await career.loadAll();
			loadError = '';
		} catch (e) {
			loadError = e.message;
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		if ($user) refresh();
	});
	$: if ($user && !data && !loading && !loadError) refresh();

	// ── derived ───────────────────────────────────────────────────────────────
	$: jobsByStage = career.STAGES.reduce((acc, s) => {
		acc[s] = (data?.jobs ?? []).filter(j => j.stage === s);
		return acc;
	}, {});

	$: dueContacts = (data?.contacts ?? []).filter(c => career.dueThisWeek(c.next_followup));
	$: otherContacts = (data?.contacts ?? []).filter(c => !career.dueThisWeek(c.next_followup));
</script>

<!-- sign-in gate -->
{#if !$user}
	<div class="gate">
		<Briefcase size={48} strokeWidth={1.5} />
		<h2>Sign in to access Career</h2>
		<p>Track your job search, resumes, and contacts in one place.</p>
	</div>
{:else}
	<div class="page">
		<!-- header + tabs -->
		<div class="page-header">
			<h1>Career</h1>
			<div class="tabs">
				<button class:active={tab === 'jobs'} on:click={() => (tab = 'jobs')}>
					<Briefcase size={16} /> Jobs
					{#if data}<span class="badge">{data.jobs.length}</span>{/if}
				</button>
				<button class:active={tab === 'resumes'} on:click={() => (tab = 'resumes')}>
					<FileText size={16} /> Resumes
					{#if data}<span class="badge">{data.resumes.length}</span>{/if}
				</button>
				<button class:active={tab === 'contacts'} on:click={() => (tab = 'contacts')}>
					<Users size={16} /> Contacts
					{#if dueContacts.length > 0}
						<span class="badge urgent">{dueContacts.length} due</span>
					{:else if data}
						<span class="badge">{data.contacts.length}</span>
					{/if}
				</button>
			</div>
		</div>

		{#if loading && !data}
			<div class="loading">Loading…</div>
		{:else if loadError}
			<div class="error">{loadError}</div>
		{:else if data}

			<!-- ── JOBS TAB ─────────────────────────────────────────────────── -->
			{#if tab === 'jobs'}
				<div class="tab-actions">
					<button class="btn-primary" on:click={() => openJobForm()}>
						<Plus size={16} /> Add Job
					</button>
				</div>

				<div class="pipeline">
					{#each career.STAGES as stage}
						<div class="pipeline-col">
							<div class="col-header">
								<span class="col-title">{career.STAGE_LABEL[stage]}</span>
								<span class="col-count">{jobsByStage[stage].length}</span>
							</div>
							<div class="col-cards">
								{#each jobsByStage[stage] as job (job.id)}
									<div class="job-card">
										<div class="job-top">
											<div class="job-info">
												<span class="job-role">{job.role}</span>
												<span class="job-company">{job.company}</span>
												{#if job.location}
													<span class="job-loc">{job.location}</span>
												{/if}
												{#if job.salary}
													<span class="job-salary">{job.salary}</span>
												{/if}
											</div>
											<div class="job-actions">
												{#if job.url}
													<a href={job.url} target="_blank" rel="noopener" class="icon-btn" title="Open job posting">
														<ExternalLink size={14} />
													</a>
												{/if}
												<button class="icon-btn" on:click={() => openJobForm(job)} title="Edit">
													<Pencil size={14} />
												</button>
												<button class="icon-btn danger" on:click={() => deleteJob(job)} title="Delete">
													<Trash2 size={14} />
												</button>
											</div>
										</div>
										{#if job.next_step}
											<div class="next-step" class:urgent={career.dueThisWeek(job.next_step_on)}>
												<Calendar size={12} />
												{job.next_step}
												{#if job.next_step_on}
													<span class="step-date">{career.formatDate(job.next_step_on)}</span>
												{/if}
											</div>
										{/if}
										{#if job.applied_on}
											<div class="applied-on">Applied {career.formatDate(job.applied_on)}</div>
										{/if}
										<!-- stage move buttons -->
										<div class="stage-nav">
											<button
												class="stage-btn"
												disabled={career.STAGES.indexOf(job.stage) === 0}
												on:click={() => moveStage(job, -1)}
												title="Move back"
											>
												<ChevronLeft size={14} />
											</button>
											<span class="stage-label">{career.STAGE_LABEL[job.stage]}</span>
											<button
												class="stage-btn"
												disabled={career.STAGES.indexOf(job.stage) === career.STAGES.length - 1}
												on:click={() => moveStage(job, 1)}
												title="Move forward"
											>
												<ChevronRight size={14} />
											</button>
										</div>
									</div>
								{/each}
								{#if jobsByStage[stage].length === 0}
									<div class="col-empty">Empty</div>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{/if}

			<!-- ── RESUMES TAB ──────────────────────────────────────────────── -->
			{#if tab === 'resumes'}
				<div class="tab-actions">
					<button class="btn-primary" on:click={() => openResumeForm()}>
						<Plus size={16} /> New Resume
					</button>
				</div>

				{#if data.resumes.length === 0}
					<div class="empty-state">
						<FileText size={40} strokeWidth={1.5} />
						<p>No resumes yet. Add your base resume to get started.</p>
					</div>
				{:else}
					<div class="resume-list">
						{#each data.resumes as r (r.id)}
							<div class="resume-card" class:is-base={r.is_base}>
								<div class="resume-top">
									<div class="resume-info">
										<span class="resume-name">{r.name}</span>
										{#if r.is_base}
											<span class="base-badge"><Star size={12} /> Base</span>
										{/if}
									</div>
									<div class="resume-actions">
										{#if !r.is_base}
											<button class="btn-sm" on:click={() => setBase(r)}>Set as base</button>
										{/if}
										<button class="btn-sm accent" on:click={() => openTailorPicker(r)}>
											<Send size={12} /> Tailor for job
										</button>
										<button class="icon-btn" on:click={() => openResumeForm(r)}><Pencil size={14} /></button>
										<button class="icon-btn danger" on:click={() => deleteResume(r)}><Trash2 size={14} /></button>
									</div>
								</div>
								{#if r.body_md}
									<pre class="resume-preview">{r.body_md.slice(0, 200)}{r.body_md.length > 200 ? '…' : ''}</pre>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			{/if}

			<!-- ── CONTACTS TAB ─────────────────────────────────────────────── -->
			{#if tab === 'contacts'}
				<div class="tab-actions">
					<button class="btn-primary" on:click={() => openContactForm()}>
						<Plus size={16} /> Add Contact
					</button>
				</div>

				{#if dueContacts.length > 0}
					<div class="section-label urgent-label">
						<AlertCircle size={14} /> Follow-ups due this week
					</div>
					<div class="contact-list">
						{#each dueContacts as c (c.id)}
							{@const due = career.formatDate(c.next_followup)}
							<div class="contact-card urgent-card">
								<div class="contact-top">
									<div class="contact-info">
										<span class="contact-name">{c.name}</span>
										{#if c.role || c.company}
											<span class="contact-meta">
												{[c.role, c.company].filter(Boolean).join(' @ ')}
											</span>
										{/if}
										{#if c.email}
											<a href="mailto:{c.email}" class="contact-email">{c.email}</a>
										{/if}
									</div>
									<div class="contact-actions">
										<span class="followup-date urgent">{due}</span>
										<button class="icon-btn" on:click={() => openContactForm(c)}><Pencil size={14} /></button>
										<button class="icon-btn danger" on:click={() => deleteContact(c)}><Trash2 size={14} /></button>
									</div>
								</div>
								{#if c.notes}
									<p class="contact-notes">{c.notes}</p>
								{/if}
							</div>
						{/each}
					</div>
				{/if}

				{#if data.contacts.length === 0}
					<div class="empty-state">
						<Users size={40} strokeWidth={1.5} />
						<p>No contacts yet. Add people you've met during your job search.</p>
					</div>
				{:else if otherContacts.length > 0}
					{#if dueContacts.length > 0}
						<div class="section-label">All contacts</div>
					{/if}
					<div class="contact-list">
						{#each otherContacts as c (c.id)}
							<div class="contact-card">
								<div class="contact-top">
									<div class="contact-info">
										<span class="contact-name">{c.name}</span>
										{#if c.role || c.company}
											<span class="contact-meta">{[c.role, c.company].filter(Boolean).join(' @ ')}</span>
										{/if}
										{#if c.email}
											<a href="mailto:{c.email}" class="contact-email">{c.email}</a>
										{/if}
									</div>
									<div class="contact-actions">
										{#if c.next_followup}
											<span class="followup-date">{career.formatDate(c.next_followup)}</span>
										{/if}
										<button class="icon-btn" on:click={() => openContactForm(c)}><Pencil size={14} /></button>
										<button class="icon-btn danger" on:click={() => deleteContact(c)}><Trash2 size={14} /></button>
									</div>
								</div>
								{#if c.notes}
									<p class="contact-notes">{c.notes}</p>
								{/if}
							</div>
						{/each}
					</div>
				{/if}
			{/if}
		{/if}
	</div>
{/if}

<!-- ── JOB MODAL ─────────────────────────────────────────────────────────────── -->
{#if showJobForm}
	<div class="modal-overlay" on:click|self={() => (showJobForm = false)}>
		<div class="modal">
			<div class="modal-header">
				<h3>{editingJob ? 'Edit Job' : 'Add Job'}</h3>
				<button class="icon-btn" on:click={() => (showJobForm = false)}><X size={18} /></button>
			</div>
			<div class="modal-body">
				<div class="form-row">
					<label>Company *
						<input bind:value={jobForm.company} placeholder="Anthropic" />
					</label>
					<label>Role *
						<input bind:value={jobForm.role} placeholder="Software Engineer" />
					</label>
				</div>
				<div class="form-row">
					<label>Location
						<input bind:value={jobForm.location} placeholder="San Francisco, CA / Remote" />
					</label>
					<label>Salary
						<input bind:value={jobForm.salary} placeholder="$150k–$180k" />
					</label>
				</div>
				<label>Job URL
					<input bind:value={jobForm.url} placeholder="https://..." type="url" />
				</label>
				<label>Stage
					<select bind:value={jobForm.stage}>
						{#each career.STAGES as s}
							<option value={s}>{career.STAGE_LABEL[s]}</option>
						{/each}
					</select>
				</label>
				<div class="form-row">
					<label>Applied on
						<input bind:value={jobForm.applied_on} type="date" />
					</label>
					<label>Next step
						<input bind:value={jobForm.next_step} placeholder="Send thank-you note" />
					</label>
					<label>Due
						<input bind:value={jobForm.next_step_on} type="date" />
					</label>
				</div>
				<label>Notes
					<textarea bind:value={jobForm.notes} rows="3" placeholder="Recruiter name, interview details…"></textarea>
				</label>
			</div>
			<div class="modal-footer">
				<button class="btn-ghost" on:click={() => (showJobForm = false)}>Cancel</button>
				<button class="btn-primary" on:click={submitJob}>
					{editingJob ? 'Save' : 'Add Job'}
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- ── RESUME MODAL ───────────────────────────────────────────────────────────── -->
{#if showResumeForm}
	<div class="modal-overlay" on:click|self={() => (showResumeForm = false)}>
		<div class="modal modal-wide">
			<div class="modal-header">
				<h3>{editingResume ? 'Edit Resume' : 'New Resume'}</h3>
				<button class="icon-btn" on:click={() => (showResumeForm = false)}><X size={18} /></button>
			</div>
			<div class="modal-body">
				<label>Name
					<input bind:value={resumeForm.name} placeholder="Base Resume / SWE v2 …" />
				</label>
				{#if !editingResume}
					<label class="checkbox-label">
						<input type="checkbox" bind:checked={resumeForm.is_base} />
						Mark as base resume
					</label>
				{/if}
				<label>Content (Markdown)
					<textarea bind:value={resumeForm.body_md} rows="20" placeholder="# Your Name&#10;&#10;## Experience&#10;…" class="resume-editor"></textarea>
				</label>
			</div>
			<div class="modal-footer">
				<button class="btn-ghost" on:click={() => (showResumeForm = false)}>Cancel</button>
				<button class="btn-primary" on:click={submitResume}>
					{editingResume ? 'Save' : 'Add Resume'}
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- ── TAILOR PICKER ──────────────────────────────────────────────────────────── -->
{#if showTailorPicker}
	<div class="modal-overlay" on:click|self={() => (showTailorPicker = false)}>
		<div class="modal">
			<div class="modal-header">
				<h3>Tailor for a job</h3>
				<button class="icon-btn" on:click={() => (showTailorPicker = false)}><X size={18} /></button>
			</div>
			<div class="modal-body">
				<p class="tailor-hint">Pick a job and an HQ order will be queued to tailor <strong>{editingResume?.name}</strong> for it.</p>
				<div class="job-picker">
					{#each (data?.jobs ?? []) as j (j.id)}
						<button
							class="job-pick-btn"
							class:selected={tailorJob?.id === j.id}
							on:click={() => (tailorJob = j)}
						>
							<span class="pick-role">{j.role}</span>
							<span class="pick-company">{j.company}</span>
							<span class="pick-stage">{career.STAGE_LABEL[j.stage]}</span>
						</button>
					{/each}
					{#if !data?.jobs?.length}
						<p class="empty-hint">No jobs yet — add one first.</p>
					{/if}
				</div>
			</div>
			<div class="modal-footer">
				<button class="btn-ghost" on:click={() => (showTailorPicker = false)}>Cancel</button>
				<button class="btn-primary" disabled={!tailorJob} on:click={submitTailor}>
					<Send size={14} /> Send to HQ
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- ── CONTACT MODAL ──────────────────────────────────────────────────────────── -->
{#if showContactForm}
	<div class="modal-overlay" on:click|self={() => (showContactForm = false)}>
		<div class="modal">
			<div class="modal-header">
				<h3>{editingContact ? 'Edit Contact' : 'Add Contact'}</h3>
				<button class="icon-btn" on:click={() => (showContactForm = false)}><X size={18} /></button>
			</div>
			<div class="modal-body">
				<label>Name *
					<input bind:value={contactForm.name} placeholder="Alex Chen" />
				</label>
				<div class="form-row">
					<label>Company
						<input bind:value={contactForm.company} placeholder="Anthropic" />
					</label>
					<label>Role
						<input bind:value={contactForm.role} placeholder="Engineering Manager" />
					</label>
				</div>
				<label>Email
					<input bind:value={contactForm.email} type="email" placeholder="alex@example.com" />
				</label>
				<div class="form-row">
					<label>Last contact
						<input bind:value={contactForm.last_contact} type="date" />
					</label>
					<label>Next follow-up
						<input bind:value={contactForm.next_followup} type="date" />
					</label>
				</div>
				<label>Notes
					<textarea bind:value={contactForm.notes} rows="3" placeholder="Met at career fair, referral for SWE role…"></textarea>
				</label>
			</div>
			<div class="modal-footer">
				<button class="btn-ghost" on:click={() => (showContactForm = false)}>Cancel</button>
				<button class="btn-primary" on:click={submitContact}>
					{editingContact ? 'Save' : 'Add Contact'}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	/* ── page shell ────────────────────────────────────────────────────────── */
	.page {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		padding: 32px 40px;
		box-sizing: border-box;
		gap: 20px;
		overflow: auto;
	}

	.gate {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 100%;
		gap: 16px;
		color: var(--text-secondary);
		text-align: center;
	}

	.gate h2 { margin: 0; font-size: 1.4rem; color: var(--text-primary); }
	.gate p { margin: 0; font-size: 0.9rem; }

	.loading, .error {
		color: var(--text-secondary);
		text-align: center;
		padding: 60px;
		font-size: 0.9rem;
	}
	.error { color: #ff7070; }

	/* ── header + tabs ─────────────────────────────────────────────────────── */
	.page-header {
		display: flex;
		align-items: center;
		gap: 24px;
		flex-shrink: 0;
	}
	.page-header h1 {
		margin: 0;
		font-size: 1.6rem;
		font-weight: 700;
	}

	.tabs {
		display: flex;
		gap: 4px;
		background: var(--surface);
		padding: 4px;
		border-radius: 12px;
		border: 1px solid var(--border);
	}
	.tabs button {
		display: flex;
		align-items: center;
		gap: 6px;
		background: none;
		border: none;
		color: var(--text-secondary);
		font-family: 'Poppins', sans-serif;
		font-size: 0.85rem;
		font-weight: 500;
		padding: 7px 14px;
		border-radius: 8px;
		cursor: pointer;
		transition: background 0.15s, color 0.15s;
	}
	.tabs button:hover { color: var(--text-primary); background: var(--surface-hover); }
	.tabs button.active { background: var(--surface-hover); color: var(--text-primary); font-weight: 600; }

	.badge {
		background: var(--surface-hover);
		border: 1px solid var(--border);
		border-radius: 10px;
		font-size: 0.7rem;
		font-weight: 600;
		padding: 1px 6px;
	}
	.badge.urgent { background: rgba(255,80,80,0.2); border-color: rgba(255,80,80,0.4); color: #ff7070; }

	.tab-actions { display: flex; gap: 10px; flex-shrink: 0; }

	/* ── buttons ───────────────────────────────────────────────────────────── */
	.btn-primary {
		display: flex; align-items: center; gap: 6px;
		background: var(--color-primary);
		color: white;
		border: none;
		padding: 8px 16px;
		border-radius: 8px;
		font-family: 'Poppins', sans-serif;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: opacity 0.15s;
	}
	.btn-primary:hover { opacity: 0.85; }
	.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }

	.btn-ghost {
		background: none; border: 1px solid var(--border-strong);
		color: var(--text-secondary);
		padding: 8px 16px; border-radius: 8px;
		font-family: 'Poppins', sans-serif; font-size: 0.85rem; font-weight: 500;
		cursor: pointer; transition: background 0.15s;
	}
	.btn-ghost:hover { background: var(--surface-hover); }

	.btn-sm {
		background: var(--surface); border: 1px solid var(--border);
		color: var(--text-secondary); padding: 4px 10px; border-radius: 6px;
		font-family: 'Poppins', sans-serif; font-size: 0.75rem; font-weight: 500;
		cursor: pointer; transition: background 0.15s; white-space: nowrap;
		display: flex; align-items: center; gap: 4px;
	}
	.btn-sm:hover { background: var(--surface-hover); color: var(--text-primary); }
	.btn-sm.accent { border-color: var(--color-primary); color: var(--color-primary); }
	.btn-sm.accent:hover { background: rgba(186,73,73,0.15); }

	.icon-btn {
		background: none; border: none; color: var(--text-muted); cursor: pointer;
		padding: 4px; border-radius: 4px; display: flex; align-items: center;
		transition: color 0.15s, background 0.15s;
	}
	.icon-btn:hover { color: var(--text-primary); background: var(--surface-hover); }
	.icon-btn.danger:hover { color: #ff7070; }

	/* ── pipeline board ────────────────────────────────────────────────────── */
	.pipeline {
		display: flex;
		gap: 12px;
		flex: 1;
		overflow-x: auto;
		min-height: 0;
		padding-bottom: 8px;
	}

	.pipeline-col {
		flex: 0 0 220px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		padding: 14px 12px;
		min-height: 200px;
	}

	.col-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border);
	}
	.col-title { font-weight: 700; font-size: 0.85rem; }
	.col-count {
		background: var(--surface-hover);
		border: 1px solid var(--border);
		border-radius: 10px;
		font-size: 0.7rem;
		font-weight: 600;
		padding: 1px 7px;
	}

	.col-cards { display: flex; flex-direction: column; gap: 8px; }
	.col-empty { color: var(--text-faint); font-size: 0.8rem; text-align: center; padding: 20px 0; }

	.job-card {
		background: var(--surface-hover);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.job-top {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}

	.job-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.job-role { font-weight: 600; font-size: 0.85rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.job-company { font-size: 0.8rem; color: var(--text-secondary); }
	.job-loc { font-size: 0.72rem; color: var(--text-muted); }
	.job-salary { font-size: 0.72rem; color: var(--text-muted); }

	.job-actions { display: flex; gap: 2px; flex-shrink: 0; }

	.next-step {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.72rem;
		color: var(--text-secondary);
		background: var(--surface);
		border-radius: 6px;
		padding: 4px 6px;
	}
	.next-step.urgent { color: #ffb347; background: rgba(255,179,71,0.1); border: 1px solid rgba(255,179,71,0.2); }

	.step-date { margin-left: auto; font-weight: 600; }

	.applied-on { font-size: 0.7rem; color: var(--text-faint); }

	.stage-nav {
		display: flex;
		align-items: center;
		gap: 4px;
		margin-top: 2px;
	}
	.stage-btn {
		background: var(--surface); border: 1px solid var(--border);
		color: var(--text-muted); border-radius: 5px; padding: 2px;
		display: flex; align-items: center; cursor: pointer; transition: 0.15s;
	}
	.stage-btn:hover:not(:disabled) { background: var(--surface-hover); color: var(--text-primary); }
	.stage-btn:disabled { opacity: 0.3; cursor: not-allowed; }
	.stage-label { flex: 1; text-align: center; font-size: 0.72rem; color: var(--text-muted); }

	/* ── resume list ───────────────────────────────────────────────────────── */
	.resume-list { display: flex; flex-direction: column; gap: 12px; }

	.resume-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.resume-card.is-base { border-color: var(--color-primary); }

	.resume-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
	.resume-info { display: flex; align-items: center; gap: 10px; }
	.resume-name { font-weight: 600; font-size: 0.95rem; }
	.base-badge {
		display: flex; align-items: center; gap: 4px;
		background: rgba(186,73,73,0.15); border: 1px solid rgba(186,73,73,0.3);
		color: var(--color-primary);
		border-radius: 10px; font-size: 0.7rem; font-weight: 600; padding: 2px 8px;
	}
	.resume-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }

	.resume-preview {
		font-size: 0.72rem;
		color: var(--text-muted);
		margin: 0;
		white-space: pre-wrap;
		word-break: break-word;
		background: var(--input-bg);
		border-radius: 6px;
		padding: 8px 10px;
		max-height: 80px;
		overflow: hidden;
		font-family: 'Courier New', monospace;
	}

	/* ── contacts list ─────────────────────────────────────────────────────── */
	.section-label {
		display: flex; align-items: center; gap: 6px;
		font-size: 0.8rem; font-weight: 600; color: var(--text-secondary);
		padding: 4px 0;
		text-transform: uppercase; letter-spacing: 0.5px;
	}
	.urgent-label { color: #ffb347; }

	.contact-list { display: flex; flex-direction: column; gap: 8px; }

	.contact-card {
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 12px 14px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.contact-card.urgent-card { border-color: rgba(255,179,71,0.4); background: rgba(255,179,71,0.05); }

	.contact-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
	.contact-info { display: flex; flex-direction: column; gap: 2px; }
	.contact-name { font-weight: 600; font-size: 0.9rem; }
	.contact-meta { font-size: 0.8rem; color: var(--text-secondary); }
	.contact-email { font-size: 0.78rem; color: var(--color-primary); text-decoration: none; }
	.contact-email:hover { text-decoration: underline; }
	.contact-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
	.followup-date { font-size: 0.78rem; color: var(--text-muted); font-weight: 600; }
	.followup-date.urgent { color: #ffb347; }
	.contact-notes { margin: 0; font-size: 0.78rem; color: var(--text-muted); }

	.empty-state {
		display: flex; flex-direction: column; align-items: center; gap: 12px;
		color: var(--text-secondary); padding: 60px; text-align: center;
	}
	.empty-state p { margin: 0; font-size: 0.9rem; }

	/* ── modal ─────────────────────────────────────────────────────────────── */
	.modal-overlay {
		position: fixed; inset: 0;
		background: rgba(0,0,0,0.6);
		backdrop-filter: blur(4px);
		z-index: 200;
		display: flex; align-items: center; justify-content: center;
		padding: 20px;
	}

	.modal {
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: 16px;
		width: 100%; max-width: 480px;
		max-height: 90vh;
		display: flex; flex-direction: column;
		overflow: hidden;
	}
	.modal.modal-wide { max-width: 680px; }

	.modal-header {
		display: flex; justify-content: space-between; align-items: center;
		padding: 18px 20px 16px;
		border-bottom: 1px solid var(--border);
		flex-shrink: 0;
	}
	.modal-header h3 { margin: 0; font-size: 1.1rem; font-weight: 700; }

	.modal-body {
		padding: 16px 20px;
		display: flex; flex-direction: column; gap: 12px;
		overflow-y: auto;
		flex: 1;
	}

	.modal-footer {
		padding: 14px 20px 18px;
		display: flex; justify-content: flex-end; gap: 10px;
		border-top: 1px solid var(--border);
		flex-shrink: 0;
	}

	label {
		display: flex; flex-direction: column; gap: 5px;
		font-size: 0.8rem; font-weight: 600; color: var(--text-secondary);
	}

	input, select, textarea {
		background: var(--input-bg);
		border: 1px solid var(--border-strong);
		border-radius: 8px;
		color: var(--text-primary);
		font-family: 'Poppins', sans-serif;
		font-size: 0.85rem;
		padding: 8px 12px;
		outline: none;
		transition: border-color 0.15s;
		width: 100%;
		box-sizing: border-box;
	}
	input:focus, select:focus, textarea:focus { border-color: var(--color-primary); }
	select option { background: var(--surface-modal); }
	textarea { resize: vertical; }
	.resume-editor { font-family: 'Courier New', monospace; font-size: 0.8rem; }

	.form-row { display: flex; gap: 10px; }
	.form-row label { flex: 1; }

	.checkbox-label {
		flex-direction: row; align-items: center; gap: 8px;
		font-size: 0.85rem; cursor: pointer;
	}
	.checkbox-label input { width: auto; }

	/* ── tailor picker ─────────────────────────────────────────────────────── */
	.tailor-hint { margin: 0; font-size: 0.85rem; color: var(--text-secondary); }
	.job-picker { display: flex; flex-direction: column; gap: 6px; max-height: 320px; overflow-y: auto; }
	.job-pick-btn {
		display: flex; align-items: center; gap: 10px;
		background: var(--surface); border: 1px solid var(--border);
		border-radius: 8px; padding: 10px 12px; cursor: pointer; text-align: left;
		transition: background 0.15s, border-color 0.15s; color: var(--text-primary);
		font-family: 'Poppins', sans-serif;
	}
	.job-pick-btn:hover { background: var(--surface-hover); }
	.job-pick-btn.selected { border-color: var(--color-primary); background: rgba(186,73,73,0.1); }
	.pick-role { font-weight: 600; font-size: 0.85rem; }
	.pick-company { font-size: 0.8rem; color: var(--text-secondary); flex: 1; }
	.pick-stage { font-size: 0.72rem; color: var(--text-muted); background: var(--surface-hover); padding: 2px 6px; border-radius: 6px; }
	.empty-hint { color: var(--text-muted); font-size: 0.85rem; text-align: center; padding: 20px; }

	/* ── mobile ────────────────────────────────────────────────────────────── */
	@media (max-width: 768px) {
		.page { padding: 20px 16px; }
		.page-header { flex-direction: column; align-items: flex-start; gap: 12px; }
		.pipeline { gap: 8px; }
		.pipeline-col { flex: 0 0 180px; }
		.form-row { flex-direction: column; gap: 8px; }
		.resume-top, .contact-top { flex-direction: column; gap: 8px; }
		.resume-actions { justify-content: flex-start; }
	}
</style>
