<script>
	import { page } from '$app/stores';
	import {
		Timer,
		ListTodo,
		BarChart3,
		Hexagon,
		User,
		Building2,
		Activity,
		CalendarDays,
		Clapperboard,
		BookOpen
	} from 'lucide-svelte';

	// One list for both navs, so a new page is one line here.
	const NAV = [
		{ href: '/today', label: 'Today', icon: CalendarDays, member: true },
		{ href: '/tasks', label: 'Tasks', icon: ListTodo },
		{ href: '/timer', label: 'Timer', icon: Timer },
		{ href: '/stats', label: 'Stats', icon: BarChart3 },
		{ href: '/training', label: 'Training', icon: Activity, member: true },
		{ href: '/study', label: 'Study', icon: BookOpen, member: true },
		{ href: '/content', label: 'Content', icon: Clapperboard, member: true },
		{ href: '/hq', label: 'HQ', icon: Building2, member: true }
	];
	// Today, Training, Study, Content and HQ read HQ-member data (hq_is_owner), so only members see them.
	$: navItems = NAV.filter((n) => !n.member || $hqMember);
	import Toast from '$lib/components/Toast.svelte';
	import SettingsModal from '$lib/components/SettingsModal.svelte';
	import SyncStatus from '$lib/components/SyncStatus.svelte';
	import { browser } from '$app/environment';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { user, hqMember } from '$lib/stores/auth';
	import { loadTasks } from '$lib/stores/tasks';
	import { settings } from '$lib/stores/settings';
	import { themes, DEFAULT_THEME } from '$lib/themes';
	import { addToast } from '$lib/stores/toast';

	let showSettings = false;
	let guestBannerClosed = browser && sessionStorage.getItem('ph_guest_banner') === 'closed';
	// Re-run the nav indicator when the HQ tab appears or disappears
	$: ($hqMember, browser && setTimeout(recalcIndicator, 0));

	// Prevent hydration flash for user icon
	let hydrated = false;
	onMount(() => {
		hydrated = true;

		// Position the nav indicator once the DOM is ready (bind:this
		// populates navLinks after the first render, so we need one tick)
		setTimeout(recalcIndicator, 0);

		// --- STALE TAB SOFT REFRESH ---
		// If the tab was backgrounded for more than 10 minutes, re-fetch data
		// when it becomes visible again — without a full page reload (no flash).
		// invalidateAll() re-runs SvelteKit load functions; loadTasks() syncs
		// the task store from the cloud. Svelte's reactivity handles the diff.
		const STALE_THRESHOLD = 10 * 60 * 1000;
		let hiddenAt = null;

		const onVisibility = async () => {
			if (document.visibilityState === 'hidden') {
				hiddenAt = Date.now();
			} else if (document.visibilityState === 'visible' && hiddenAt) {
				if (Date.now() - hiddenAt > STALE_THRESHOLD) {
					addToast('Refreshing data…', 'info');
					await invalidateAll();
					if ($user) loadTasks();
				}
				hiddenAt = null;
			}
		};
		document.addEventListener('visibilitychange', onVisibility);

		// --- RESIZE: recalc nav indicator when viewport changes ---
		// (e.g. switching monitors with different DPR/resolution)
		window.addEventListener('resize', recalcIndicator);

		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('resize', recalcIndicator);
		};
	});

	// --- NEW REACTIVE LOGIC ---
	// When the user logs in, immediately pull their tasks from the cloud.
	$: if ($user) {
		loadTasks();
	}
	// --------------------------

	// --- THEME APPLICATION ---
	// Runs whenever settings.theme changes. Sets CSS custom properties on <html>
	// so every component can consume them via var(--...).
	$: if (browser) {
		const t = themes[$settings.theme] ?? themes[DEFAULT_THEME];
		Object.entries(t).forEach(([key, val]) => {
			document.documentElement.style.setProperty(key, val);
		});
	}

	// --- SLIDING INDICATOR LOGIC ---
	let navLinks = {};
	let indicatorStyle = '';

	function recalcIndicator() {
		const activeLink = navLinks[$page.url.pathname];
		if (activeLink) {
			const rect = activeLink.getBoundingClientRect();
			const parentRect = activeLink.parentElement.getBoundingClientRect();
			indicatorStyle = `left: ${rect.left - parentRect.left}px; width: ${rect.width}px;`;
		}
	}

	// Re-run whenever the route changes
	$: ($page.url.pathname, recalcIndicator());
</script>

<Toast />

{#if showSettings}
	<SettingsModal on:close={() => (showSettings = false)} />
{/if}

<div class="app-shell">
	<!-- Desktop top nav -->
	<nav class="top-nav">
		<div class="nav-left">
			<div class="logo-icon">
				<Hexagon size={18} strokeWidth={2.5} />
			</div>
			<span class="brand-name">ProjectHub</span>
		</div>

		<div class="nav-center">
			<div class="nav-links-wrapper">
				{#if indicatorStyle}<div class="nav-indicator" style={indicatorStyle}></div>{/if}
				{#each navItems as n (n.href)}
					<a
						href={n.href}
						class:active={$page.url.pathname === n.href}
						bind:this={navLinks[n.href]}
						title={n.label}
					>
						<svelte:component this={n.icon} size={16} /> <span class="label">{n.label}</span>
					</a>
				{/each}
			</div>
		</div>

		<div class="nav-right">
			<SyncStatus />
			<button
				class="profile-btn"
				on:click={() => (showSettings = true)}
				style="opacity: {hydrated ? 1 : 0}; transition: opacity 0.5s ease-out"
			>
				{#if $user && $user.email}
					<span class="user-name">{$user.email.split('@')[0]}</span>
					<div class="avatar-circle">
						{$user.email[0].toUpperCase()}
					</div>
				{:else}
					<span class="user-name">Focus User</span>
					<div class="avatar-circle">
						<User size={18} />
					</div>
				{/if}
			</button>
		</div>
	</nav>

	{#if hydrated && !$user && !guestBannerClosed}
		<div class="guest-banner" role="status">
			<span>Your tasks are only saved in this browser.</span>
			<button class="guest-cta" on:click={() => (showSettings = true)}>
				Create a free account
			</button>
			<button
				class="guest-close"
				aria-label="Dismiss"
				on:click={() => {
					guestBannerClosed = true;
					sessionStorage.setItem('ph_guest_banner', 'closed');
				}}>×</button
			>
		</div>
	{/if}

	<main>
		<slot />
	</main>

	<!-- Mobile bottom nav -->
	<nav class="bottom-nav">
		{#each navItems as n (n.href)}
			<a href={n.href} class:active={$page.url.pathname === n.href}>
				<svelte:component this={n.icon} size={22} />
				<span>{n.label}</span>
			</a>
		{/each}
		<button
			class="bottom-nav-btn"
			on:click={() => (showSettings = true)}
			style="opacity: {hydrated ? 1 : 0}; transition: opacity 0.5s ease-out"
		>
			{#if $user && $user.email}
				<div class="avatar-circle-sm">{$user.email[0].toUpperCase()}</div>
			{:else}
				<User size={22} />
			{/if}
			<span>Profile</span>
		</button>
	</nav>
</div>

<style>
	/* CSS VARIABLE DEFAULTS (Graphite theme; the active theme overrides these on load) */
	:global(:root) {
		--bg-gradient: #0e1014;
		--color-primary: #f25f4c;
		--color-primary-2: #ff7d6b;
		--on-primary: #ffffff;
		--text-primary: #eceef2;
		--text-secondary: #a7acb7;
		--text-muted: #7a808c;
		--text-faint: #59606b;
		--surface: #15171c;
		--surface-hover: #191c22;
		--surface-modal: #17191f;
		--border: #23262e;
		--border-strong: #31353e;
		--input-bg: #0f1115;
		--card-bg: #1d2027;
		--card-border: #2a2e37;
		--card-text: #eceef2;
		--card-text-2: #a7acb7;
		--card-muted: #7a808c;
		--track: #2a2e37;
		--nav-active-bg: #272b34;
		--nav-active-text: #ffffff;
		--success: #3ecf8e;
		--warning: #f5b041;
		--danger: #ff6b6b;
		--info: #5aa9ff;

		/* Shared scale: one font, one set of radii, used by every page */
		--font: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
		--radius-lg: 18px;
		--radius-md: 12px;
		--radius-sm: 8px;
		--page-max: 1360px;
	}

	:global(body) {
		margin: 0;
		font-family: var(--font);
		font-feature-settings: 'cv11', 'ss01';
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
		background: var(--bg-gradient);
		background-attachment: fixed;
		color: var(--text-primary);
		height: 100vh;
		/* overflow: hidden is fine on desktop only — mobile overrides below */
		overflow: hidden;
	}

	/* Form controls don't inherit the page font by default */
	:global(button),
	:global(input),
	:global(select),
	:global(textarea) {
		font-family: inherit;
	}

	:global(:focus-visible) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}

	.app-shell {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	/* ── TOP NAV (desktop) ── */
	.top-nav {
		height: 68px;
		width: 100%;
		max-width: var(--page-max);
		margin: 0 auto;
		padding: 0 20px;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		flex-shrink: 0;
	}

	.nav-left {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.logo-icon {
		width: 34px;
		height: 34px;
		border-radius: 10px;
		background: var(--color-primary);
		color: var(--on-primary);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.brand-name {
		font-weight: 700;
		font-size: 1.1rem;
		letter-spacing: -0.02em;
	}

	.nav-center {
		background: var(--surface);
		padding: 4px;
		border-radius: 999px;
		border: 1px solid var(--border);
	}

	.nav-links-wrapper {
		position: relative;
		display: flex;
		gap: 2px;
	}

	.nav-indicator {
		position: absolute;
		top: 0;
		bottom: 0;
		background: var(--nav-active-bg);
		border-radius: 999px;
		transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
		z-index: 0;
	}

	a {
		color: var(--text-secondary);
		text-decoration: none;
		padding: 8px 18px;
		border-radius: 999px;
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.875rem;
		font-weight: 500;
		transition: color 0.15s ease;
		position: relative;
		z-index: 1;
	}

	a:hover {
		color: var(--text-primary);
	}

	a.active {
		color: var(--nav-active-text);
		font-weight: 600;
	}

	/* eight pages: drop the labels before the links run into the sync pill */
	@media (max-width: 1640px) and (min-width: 769px) {
		.nav-links-wrapper .label {
			display: none;
		}
		.nav-links-wrapper a {
			padding: 8px 14px;
		}
	}

	.nav-right {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
	}

	.profile-btn {
		background: var(--surface);
		border: 1px solid var(--border);
		color: var(--text-primary);
		padding: 4px 4px 4px 14px;
		border-radius: 999px;
		cursor: pointer;
		font-weight: 500;
		display: flex;
		align-items: center;
		gap: 10px;
		transition: background 0.15s, border-color 0.15s;
	}

	.profile-btn:hover {
		background: var(--surface-hover);
		border-color: var(--border-strong);
	}

	.user-name {
		font-size: 0.875rem;
	}

	.avatar-circle {
		width: 30px;
		height: 30px;
		background: var(--color-primary);
		color: var(--on-primary);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		font-size: 0.85rem;
	}

	main {
		flex: 1;
		display: flex;
		justify-content: center;
		align-items: flex-start;
		min-height: 0;
		/* overflow: hidden only on desktop — mobile overrides to visible */
		overflow: hidden;
	}

	/* ── BOTTOM NAV (mobile only) ── */
	.bottom-nav {
		display: none;
	}

	/* ── MOBILE BREAKPOINT ── */
	@media (max-width: 768px) {
		:global(body) {
			/* Never lock body scroll on mobile — it traps content below the fold */
			overflow-x: hidden;
			overflow-y: auto;
			height: auto;
		}

		.top-nav {
			display: none;
		}

		main {
			/* Leave room for bottom nav — let content scroll naturally with the page */
			padding-bottom: calc(64px + env(safe-area-inset-bottom));
			align-items: flex-start;
			overflow: visible;
			height: auto;
			min-height: 0;
		}

		.bottom-nav {
			display: flex;
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			height: 64px;
			background: var(--surface-modal);
			border-top: 1px solid var(--border);
			backdrop-filter: blur(20px);
			-webkit-backdrop-filter: blur(20px);
			z-index: 100;
			padding-bottom: env(safe-area-inset-bottom);
			overflow-x: auto;
			scrollbar-width: none;
		}

		.bottom-nav a,
		.bottom-nav-btn {
			flex: 1 0 60px; /* 9 items: the bar scrolls sideways on narrow phones */
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 4px;
			color: var(--text-muted);
			text-decoration: none;
			font-size: 0.68rem;
			font-weight: 500;
			background: none;
			border: none;
			cursor: pointer;
			padding: 0;
			transition: color 0.15s ease;
		}

		.bottom-nav a.active {
			color: var(--text-primary);
			font-weight: 600;
			border-radius: 0;
			padding: 0;
		}

		.bottom-nav a:hover,
		.bottom-nav-btn:hover {
			color: var(--text-primary);
		}

		.avatar-circle-sm {
			width: 24px;
			height: 24px;
			background: var(--color-primary);
			color: var(--on-primary);
			border-radius: 50%;
			display: flex;
			align-items: center;
			justify-content: center;
			font-weight: 700;
			font-size: 0.72rem;
		}
	}

	/* Signed-out nudge: shown until the visitor makes an account or dismisses it */
	.guest-banner {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		flex-wrap: wrap;
		margin: 0 auto;
		padding: 8px 16px;
		font-size: 0.9rem;
		color: var(--text-muted);
		background: var(--surface);
		border-bottom: 1px solid var(--border-strong);
	}
	.guest-cta {
		background: var(--color-primary);
		color: white;
		border: none;
		border-radius: 999px;
		padding: 6px 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.guest-close {
		background: transparent;
		border: none;
		color: var(--text-faint);
		font-size: 1.2rem;
		cursor: pointer;
		line-height: 1;
	}
</style>
