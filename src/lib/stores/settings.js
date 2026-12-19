import { writable } from 'svelte/store';
import { browser } from '$app/environment';
import { DEFAULT_THEME } from '$lib/themes';

const defaultSettings = {
	pomodoro: 25,
	shortBreak: 5,
	longBreak: 15,
	autoStart: false,
	longBreakInterval: 4,

	// Theme is localStorage-only — each device keeps its own preference.
	// Valid values are keys of the `themes` object in src/lib/themes.js.
	theme: DEFAULT_THEME,

	// Bumped when a UI refresh needs a one-time settings migration.
	uiVersion: 2,

	// Browser notifications — off by default until user opts in.
	notifications: false
};

function loadSaved() {
	if (!browser || !localStorage.getItem('settings')) return defaultSettings;
	const saved = JSON.parse(localStorage.getItem('settings'));
	// UI refresh (v2): the old default red theme moves to the new default once.
	// Anyone who wants it back can pick "Tomato" in Settings.
	if (!saved.uiVersion) {
		if (!saved.theme || saved.theme === 'pomodoro') saved.theme = DEFAULT_THEME;
		saved.uiVersion = 2;
	}
	return { ...defaultSettings, ...saved };
}

const initialSettings = loadSaved();

export const settings = writable(initialSettings);

if (browser) {
	settings.subscribe((value) => {
		localStorage.setItem('settings', JSON.stringify(value));
	});
}
