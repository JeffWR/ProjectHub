<script>
	import { createEventDispatcher } from 'svelte';
	import { fade, scale } from 'svelte/transition';
	import { X, User, LogOut, Loader2, Mail, Download, Trash2, Building2 } from 'lucide-svelte';
	import { supabase } from '$lib/supabase';
	import { user, hqMember } from '$lib/stores/auth';
	import { addToast } from '$lib/stores/toast';
	import { settings } from '$lib/stores/settings';
	import { themes, themeLabels } from '$lib/themes';
	import { requestPermission } from '$lib/notifications';

	const dispatch = createEventDispatcher();

	let loading = false;
	let notifPermission =
		typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

	async function toggleNotifications() {
		if ($settings.notifications) {
			// Turn off — just flip the setting
			settings.update((s) => ({ ...s, notifications: false }));
		} else {
			// Turn on — ask for permission first if not already granted
			if (notifPermission !== 'granted') {
				notifPermission = await requestPermission();
			}
			if (notifPermission === 'granted') {
				settings.update((s) => ({ ...s, notifications: true }));
			} else {
				addToast('Please allow notifications in your browser settings', 'error');
			}
		}
	}
	let email = '';
	let password = '';
	let isSignUp = false; // Toggle between login and signup
	let showEmailVerification = false;

	// Email validation regex
	const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

	// 1. HANDLE SIGN UP (Email + Password)
	async function handleSignUp() {
		if (!email || !password) {
			addToast('Please enter email and password', 'error');
			return;
		}

		if (!emailRegex.test(email)) {
			addToast('Please enter a valid email address', 'error');
			return;
		}

		if (password.length < 6) {
			addToast('Password must be at least 6 characters', 'error');
			return;
		}

		loading = true;

		try {
			const redirectUrl = import.meta.env.PROD
				? 'https://project-hubs.com'
				: window.location.origin;

			const { data, error } = await supabase.auth.signUp({
				email,
				password,
				options: {
					emailRedirectTo: redirectUrl
				}
			});

			if (error) throw error;

			if (data?.user) {
				showEmailVerification = true;
				addToast('Account created! Please check your email to verify.', 'success');
			}
		} catch (error) {
			console.error('Sign up error:', error);
			addToast(error.message || 'Failed to create account', 'error');
		} finally {
			loading = false;
		}
	}

	// 2. HANDLE LOGIN (Email + Password)
	async function handleLogin() {
		if (!email || !password) {
			addToast('Please enter email and password', 'error');
			return;
		}

		if (!emailRegex.test(email)) {
			addToast('Please enter a valid email address', 'error');
			return;
		}

		loading = true;

		try {
			const { data, error } = await supabase.auth.signInWithPassword({
				email,
				password
			});

			if (error) throw error;

			if (data?.user) {
				addToast('Logged in successfully!', 'success');
				dispatch('close');
			}
		} catch (error) {
			console.error('Login error:', error);
			addToast(error.message || 'Failed to log in', 'error');
		} finally {
			loading = false;
		}
	}

	const redirectBase = () =>
		import.meta.env.PROD ? 'https://project-hubs.com' : window.location.origin;

	// 3. FORGOT PASSWORD: Supabase emails a link that opens /reset
	async function handleForgot() {
		if (!emailRegex.test(email)) {
			addToast('Type your email above first', 'error');
			return;
		}
		loading = true;
		const { error } = await supabase.auth.resetPasswordForEmail(email, {
			redirectTo: `${redirectBase()}/reset`
		});
		loading = false;
		if (error) addToast(error.message, 'error');
		else addToast('If that email has an account, a reset link is on its way.', 'success');
	}

	// 4. RESEND VERIFICATION
	async function handleResend() {
		loading = true;
		const { error } = await supabase.auth.resend({
			type: 'signup',
			email,
			options: { emailRedirectTo: redirectBase() }
		});
		loading = false;
		if (error) addToast(error.message, 'error');
		else addToast('Verification email sent again.', 'success');
	}

	// 5. YOUR DATA: download everything, or delete the account and all of its rows
	async function handleExport() {
		loading = true;
		try {
			const [tasksRes, sessionsRes] = await Promise.all([
				supabase.from('tasks').select('*'),
				supabase.from('pomodoro_sessions').select('*')
			]);
			if (tasksRes.error) throw tasksRes.error;
			if (sessionsRes.error) throw sessionsRes.error;
			const blob = new Blob(
				[
					JSON.stringify(
						{
							exported_at: new Date().toISOString(),
							email: $user.email,
							tasks: tasksRes.data,
							pomodoro_sessions: sessionsRes.data
						},
						null,
						2
					)
				],
				{ type: 'application/json' }
			);
			const a = document.createElement('a');
			a.href = URL.createObjectURL(blob);
			a.download = `projecthub-export-${new Date().toISOString().slice(0, 10)}.json`;
			a.click();
			URL.revokeObjectURL(a.href);
		} catch (error) {
			addToast(error.message || 'Export failed', 'error');
		} finally {
			loading = false;
		}
	}

	let confirmDelete = false;
	let deleteText = '';
	async function handleDeleteAccount() {
		if (deleteText !== 'DELETE') return;
		loading = true;
		const { error } = await supabase.rpc('delete_my_account');
		if (error) {
			loading = false;
			addToast(error.message, 'error');
			return;
		}
		await supabase.auth.signOut();
		loading = false;
		addToast('Your account and all of its data were deleted.', 'success');
		dispatch('close');
	}

	// 6. HANDLE LOGOUT
	async function handleSignOut() {
		loading = true;
		try {
			const { error } = await supabase.auth.signOut();
			if (error) throw error;

			addToast('Signed out successfully', 'success');
			dispatch('close');
		} catch (error) {
			console.error('Sign out error:', error);
			addToast('Failed to sign out', 'error');
		} finally {
			loading = false;
		}
	}
</script>

<div
	class="modal-backdrop"
	on:click|self={() => dispatch('close')}
	transition:fade={{ duration: 200 }}
>
	<div class="modal-glass" transition:scale={{ start: 0.95, duration: 200 }}>
		<div class="modal-header">
			<h2>{$user ? 'Account' : 'Welcome'}</h2>
			<button class="close-btn" on:click={() => dispatch('close')}>
				<X size={24} />
			</button>
		</div>

		{#if $user}
			<div class="section profile-section">
				<div class="avatar">
					{$user.email ? $user.email[0].toUpperCase() : 'U'}
				</div>
				<div class="user-info">
					<h3>My Account</h3>
					<span class="email">{$user.email}</span>
					<span class="badge free">Free</span>
				</div>
			</div>

			<div class="divider"></div>

			<div class="section">
				<h3>Your data</h3>
				<p class="sub-text">
					Only you can see your tasks and stats. Download a copy any time, or delete the account and
					everything in it.
				</p>
				<div class="data-actions">
					<button class="btn-secondary" on:click={handleExport} disabled={loading}>
						<Download size={16} /> Download my data
					</button>
					<button
						class="btn-danger-text"
						on:click={() => (confirmDelete = !confirmDelete)}
						disabled={loading}
					>
						<Trash2 size={16} /> Delete account
					</button>
				</div>
				{#if confirmDelete}
					<div class="delete-confirm">
						<p class="sub-text">
							This permanently deletes your account, tasks, sessions and HQ data. Type
							<strong>DELETE</strong> to confirm.
						</p>
						<input
							bind:value={deleteText}
							placeholder="DELETE"
							aria-label="Type DELETE to confirm"
						/>
						<button
							class="btn-danger"
							disabled={deleteText !== 'DELETE' || loading}
							on:click={handleDeleteAccount}
						>
							Delete forever
						</button>
					</div>
				{/if}
			</div>

			{#if !$hqMember}
				<div class="section">
					<a class="hq-invite" href="/hq" on:click={() => dispatch('close')}>
						<Building2 size={16} /> Agent HQ is invite-only. Request access →
					</a>
				</div>
			{/if}

			<div class="divider"></div>
		{:else}
			<div class="login-container">
				<div class="login-icon">
					<User size={48} strokeWidth={1.5} />
				</div>
				<h3>{isSignUp ? 'Create Account' : 'Sign In'}</h3>
				<p>Save your tasks and stats across all your devices.</p>

				{#if showEmailVerification}
					<div class="magic-sent">
						<Mail size={32} />
						<p>Check your email! Click the verification link to activate your account.</p>
						<button class="btn-text" on:click={handleResend} disabled={loading}>
							Didn't get it? Send again
						</button>
						<button class="btn-text" on:click={() => (showEmailVerification = false)}>
							Back to login
						</button>
					</div>
				{:else}
					<div class="input-group">
						<input
							type="email"
							placeholder="Email address"
							bind:value={email}
							on:keydown={(e) => e.key === 'Enter' && (isSignUp ? handleSignUp() : handleLogin())}
						/>
					</div>

					<div class="input-group">
						<input
							type="password"
							placeholder="Password (min 6 characters)"
							bind:value={password}
							on:keydown={(e) => e.key === 'Enter' && (isSignUp ? handleSignUp() : handleLogin())}
						/>
					</div>

					<button
						class="btn-primary"
						on:click={isSignUp ? handleSignUp : handleLogin}
						disabled={loading}
					>
						{#if loading}
							<Loader2 size={18} class="spin" />
						{:else}
							{isSignUp ? 'Create Account' : 'Sign In'}
						{/if}
					</button>

					{#if !isSignUp}
						<button class="btn-text forgot" on:click={handleForgot} disabled={loading}>
							Forgot password?
						</button>
					{/if}

					<div class="toggle-auth">
						<span>
							{isSignUp ? 'Already have an account?' : "Don't have an account?"}
						</span>
						<button class="btn-text" on:click={() => (isSignUp = !isSignUp)}>
							{isSignUp ? 'Sign in' : 'Sign up'}
						</button>
					</div>
				{/if}
			</div>
		{/if}

		<!-- Notifications toggle — always visible -->
		<div class="section">
			<div class="notif-row">
				<div class="notif-label">
					<h3>Notifications</h3>
					<p class="sub-text">Get alerted when a session or break ends.</p>
				</div>
				<button
					class="toggle-btn"
					class:active={$settings.notifications}
					on:click={toggleNotifications}
					title={$settings.notifications ? 'Disable notifications' : 'Enable notifications'}
				>
					<span class="toggle-knob"></span>
				</button>
			</div>
			{#if notifPermission === 'denied'}
				<p class="notif-warning">
					Notifications are blocked by your browser. Enable them in your browser's site settings.
				</p>
			{/if}
		</div>

		<!-- Theme picker — always visible regardless of login state -->
		<div class="section">
			<h3>Theme</h3>
			<div class="theme-options">
				{#each Object.keys(themes) as key}
					<button
						class="theme-btn {$settings.theme === key ? 'active' : ''}"
						on:click={() => settings.update((s) => ({ ...s, theme: key }))}
						title={themeLabels[key]}
					>
						<div class="theme-swatch" style="background: {themes[key]['--bg-gradient']}"></div>
						<span>{themeLabels[key]}</span>
					</button>
				{/each}
			</div>
		</div>

		{#if $user}
			<div class="modal-footer">
				<button class="btn-signout" on:click={handleSignOut} disabled={loading}>
					{#if loading}<Loader2 size={16} class="spin" />{:else}<LogOut size={16} />{/if}
					Sign Out
				</button>
			</div>
		{/if}
	</div>
</div>

<style>
	/* UTILITIES */
	.spin {
		animation: spin 1s linear infinite;
	}
	@keyframes spin {
		from {
			transform: rotate(0deg);
		}
		to {
			transform: rotate(360deg);
		}
	}

	/* LAYOUT & CONTAINERS */
	.modal-backdrop {
		position: fixed;
		inset: 0;
		z-index: 9999;
		background: rgba(0, 0, 0, 0.6);
		backdrop-filter: blur(8px);
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 20px;
	}
	.modal-glass {
		width: 100%;
		max-width: 450px;
		background: var(--surface-modal);
		border: 1px solid var(--border-strong);
		border-radius: 24px;
		padding: 30px;
		box-shadow:
			0 40px 80px rgba(0, 0, 0, 0.6),
			var(--shadow);
		color: var(--text-primary);
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	@media (max-width: 768px) {
		.modal-backdrop {
			align-items: center;
			justify-content: center;
			padding: 16px;
			box-sizing: border-box;
		}
		.modal-glass {
			max-width: 100%;
			width: 100%;
			border-radius: 20px;
			padding: 24px 20px;
			max-height: calc(100vh - 32px);
			overflow-y: auto;
			gap: 16px;
		}
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.modal-header h2 {
		margin: 0;
		font-size: 1.5rem;
	}
	.close-btn {
		background: transparent;
		border: none;
		color: var(--text-faint);
		cursor: pointer;
		padding: 5px;
		border-radius: 50%;
		transition: 0.2s;
	}
	.close-btn:hover {
		background: var(--surface);
		color: var(--text-primary);
	}

	/* PROFILE VIEW */
	.profile-section {
		display: flex;
		align-items: center;
		gap: 15px;
	}
	.avatar {
		width: 50px;
		height: 50px;
		background: var(--color-primary);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: 1.2rem;
		color: var(--on-primary);
	}
	.user-info {
		display: flex;
		flex-direction: column;
	}
	.user-info h3 {
		margin: 0;
		font-size: 1rem;
	}
	.email {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.badge {
		margin-top: 4px;
		padding: 2px 6px;
		border-radius: 4px;
		font-size: 0.7rem;
		width: fit-content;
	}
	.badge.free {
		background: rgba(255, 255, 255, 0.1);
		color: rgba(255, 255, 255, 0.7);
	}

	.divider {
		height: 1px;
		background: var(--border);
	}
	.sub-text {
		font-size: 0.85rem;
		color: var(--text-secondary);
		margin-bottom: 10px;
		margin-top: 0;
	}

	/* LOGIN VIEW */
	.login-container {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 15px;
		padding: 20px 0;
	}
	.login-icon {
		width: 80px;
		height: 80px;
		background: rgba(255, 255, 255, 0.05);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 10px;
	}
	.login-container h3 {
		margin: 0;
		font-size: 1.4rem;
	}
	.login-container p {
		margin: 0;
		color: var(--text-secondary);
		font-size: 0.9rem;
	}

	.input-group {
		width: 100%;
	}
	input {
		width: 100%;
		padding: 12px;
		border-radius: 10px;
		border: 1px solid var(--border-strong);
		background: var(--input-bg);
		color: var(--text-primary);
		outline: none;
		box-sizing: border-box;
		font-family: inherit;
	}
	input:focus {
		border-color: var(--color-primary);
		background: var(--surface);
	}

	/* BUTTONS */
	.btn-primary {
		width: 100%;
		background: var(--color-primary);
		color: var(--on-primary);
		border: none;
		padding: 12px;
		border-radius: 10px;
		font-weight: 600;
		cursor: pointer;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 8px;
		transition: 0.2s;
		font-size: 1rem;
	}
	.btn-primary:hover {
		filter: brightness(1.06);
	}
	.btn-primary:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.modal-footer {
		margin-top: auto;
		padding-top: 20px;
		border-top: 1px solid var(--border);
		width: 100%;
		display: flex;
		justify-content: flex-start;
	}
	.btn-signout {
		background: transparent;
		border: none;
		color: var(--danger);
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.9rem;
		font-weight: 600;
		padding: 0;
	}
	.btn-signout:hover {
		text-decoration: underline;
	}

	.magic-sent {
		background: rgba(76, 175, 80, 0.1);
		color: var(--success);
		padding: 20px;
		border-radius: 12px;
		border: 1px solid rgba(76, 175, 80, 0.3);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		width: 100%;
		box-sizing: border-box;
	}

	/* AUTH TOGGLE */
	.toggle-auth {
		display: flex;
		gap: 5px;
		justify-content: center;
		align-items: center;
		font-size: 0.85rem;
		color: var(--text-secondary);
		margin-top: 5px;
	}
	.btn-text {
		background: transparent;
		border: none;
		color: var(--color-primary);
		font-weight: 600;
		cursor: pointer;
		padding: 0;
		font-size: inherit;
		text-decoration: underline;
	}
	.btn-text:hover {
		color: var(--color-primary-2);
	}

	/* THEME PICKER */
	.theme-options {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
	}
	.theme-btn {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		background: none;
		border: none;
		cursor: pointer;
		padding: 8px;
		border-radius: 14px;
		transition: background 0.15s;
	}
	.theme-btn:hover {
		background: var(--surface);
	}
	.theme-swatch {
		width: 44px;
		height: 44px;
		border-radius: 12px;
		border: 2px solid var(--border-strong);
		transition:
			border-color 0.15s,
			transform 0.15s;
	}
	.theme-btn.active .theme-swatch {
		border-color: var(--text-primary);
		transform: scale(1.1);
	}
	.theme-btn span {
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: capitalize;
	}
	.theme-btn.active span {
		color: var(--text-primary);
	}

	/* NOTIFICATIONS TOGGLE */
	.notif-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.notif-label h3 {
		margin: 0 0 2px 0;
	}
	.notif-label .sub-text {
		margin: 0;
	}
	.toggle-btn {
		flex-shrink: 0;
		width: 48px;
		height: 28px;
		border-radius: 999px;
		border: none;
		background: var(--border-strong);
		cursor: pointer;
		padding: 3px;
		display: flex;
		align-items: center;
		transition: background 0.2s;
	}
	.toggle-btn.active {
		background: var(--success);
	}
	.toggle-knob {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: white;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
		transition: transform 0.2s;
		display: block;
	}
	.toggle-btn.active .toggle-knob {
		transform: translateX(20px);
	}
	.notif-warning {
		margin: 8px 0 0 0;
		font-size: 0.78rem;
		color: var(--danger);
		line-height: 1.4;
	}

	@media (max-width: 768px) {
		.theme-options {
			gap: 8px;
		}
		.theme-swatch {
			width: 38px;
			height: 38px;
		}
		.login-container {
			padding: 10px 0;
			gap: 12px;
		}
		.login-icon {
			width: 60px;
			height: 60px;
			margin-bottom: 0;
		}
		.sub-text {
			font-size: 0.8rem;
		}
	}

	/* YOUR DATA */
	.data-actions {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
		margin-top: 10px;
	}
	.btn-secondary,
	.btn-danger-text,
	.btn-danger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		border-radius: 10px;
		padding: 8px 14px;
		font-weight: 600;
		cursor: pointer;
		font-size: 0.85rem;
	}
	.btn-secondary {
		background: var(--surface);
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
	}
	.btn-danger-text {
		background: transparent;
		border: 1px solid transparent;
		color: var(--danger);
	}
	.btn-danger {
		background: var(--danger);
		border: none;
		color: white;
	}
	.btn-danger:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.delete-confirm {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 12px;
		padding: 12px;
		border: 1px solid var(--danger);
		border-radius: 12px;
	}
	.delete-confirm input {
		padding: 8px 10px;
		border-radius: 8px;
		border: 1px solid var(--border-strong);
		background: var(--surface);
		color: var(--text-primary);
	}
	.hq-invite {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--text-muted);
		font-size: 0.85rem;
		text-decoration: none;
	}
	.hq-invite:hover {
		color: var(--text-primary);
	}
	.forgot {
		align-self: flex-end;
		font-size: 0.8rem;
	}
</style>
