// ─── THEME DEFINITIONS ───────────────────────────────────────────────────────
// Each key is a CSS custom property set on <html> at runtime.
// To add a new theme: add an entry here (and mirror it in src/app.html, which
// applies the saved theme before the app loads so there is no colour flash).
//
// Token groups
//   page      --bg-gradient
//   surfaces  --surface (panels), --surface-hover, --surface-modal, --input-bg
//   lines     --border, --border-strong
//   text      --text-primary/secondary/muted/faint (on the page and panels)
//   accent    --color-primary(-2) and --on-primary (text/icons drawn on the accent)
//   cards     --card-* (task cards sit on panels and may differ from them)
//   nav       --nav-active-bg / --nav-active-text (selected tab pill)
//   status    --success / --warning / --danger / --info
//
// Keys stay 'pomodoro' | 'dark' | 'light' so saved preferences keep working;
// the labels shown to people are in themeLabels.

export const themes = {
	dark: {
		'--bg-gradient': 'radial-gradient(1200px 520px at 50% -160px, #11151b 0%, #06080b 70%)',
		'--color-primary': '#f25f4c',
		'--color-primary-2': '#ff7d6b',
		'--on-primary': '#ffffff',
		'--text-primary': '#eceef2',
		'--text-secondary': '#a7acb7',
		'--text-muted': '#7a808c',
		'--text-faint': '#59606b',
		'--surface': '#0e1115',
		'--surface-hover': '#13161c',
		'--surface-modal': '#101318',
		'--border': '#1d2128',
		'--border-strong': '#2b3038',
		'--input-bg': '#090b0e',
		'--shadow': '0 10px 30px rgba(0,0,0,0.25)',
		'--card-bg': '#161a20',
		'--card-border': '#242932',
		'--card-text': '#eceef2',
		'--card-text-2': '#a7acb7',
		'--card-muted': '#7a808c',
		'--track': '#242932',
		'--nav-active-bg': '#222731',
		'--nav-active-text': '#ffffff',
		'--success': '#3ecf8e',
		'--warning': '#f5b041',
		'--danger': '#ff6b6b',
		'--info': '#5aa9ff'
	},
	light: {
		'--bg-gradient': 'linear-gradient(180deg, #f7f7f4 0%, #f1f1ed 100%)',
		'--color-primary': '#e0533f',
		'--color-primary-2': '#f06a57',
		'--on-primary': '#ffffff',
		'--text-primary': '#18191d',
		'--text-secondary': '#50545c',
		'--text-muted': '#7d818a',
		'--text-faint': '#a3a6ad',
		'--surface': '#ffffff',
		'--surface-hover': '#fdfdfc',
		'--surface-modal': '#ffffff',
		'--border': '#e7e7e2',
		'--border-strong': '#d7d7d1',
		'--input-bg': '#f4f4f1',
		'--shadow': '0 1px 2px rgba(16,17,20,0.04), 0 8px 24px rgba(16,17,20,0.05)',
		'--card-bg': '#ffffff',
		'--card-border': '#e7e7e2',
		'--card-text': '#18191d',
		'--card-text-2': '#50545c',
		'--card-muted': '#7d818a',
		'--track': '#ededea',
		'--nav-active-bg': '#18191d',
		'--nav-active-text': '#ffffff',
		'--success': '#1f9d64',
		'--warning': '#c27c0e',
		'--danger': '#d93a3a',
		'--info': '#2f7fe0'
	},
	pomodoro: {
		'--bg-gradient': 'linear-gradient(160deg, #bb4a42 0%, #a53d37 100%)',
		'--color-primary': '#ffffff',
		'--color-primary-2': '#ffe3df',
		'--on-primary': '#b0433c',
		'--text-primary': '#ffffff',
		'--text-secondary': 'rgba(255,255,255,0.82)',
		'--text-muted': 'rgba(255,255,255,0.64)',
		'--text-faint': 'rgba(255,255,255,0.46)',
		'--surface': 'rgba(0,0,0,0.13)',
		'--surface-hover': 'rgba(0,0,0,0.17)',
		'--surface-modal': '#2b1816',
		'--border': 'rgba(255,255,255,0.10)',
		'--border-strong': 'rgba(255,255,255,0.20)',
		'--input-bg': 'rgba(0,0,0,0.20)',
		'--shadow': 'none',
		'--card-bg': '#ffffff',
		'--card-border': 'transparent',
		'--card-text': '#1d1f24',
		'--card-text-2': '#555962',
		'--card-muted': '#8b8f97',
		'--track': '#efeded',
		'--nav-active-bg': '#ffffff',
		'--nav-active-text': '#b0433c',
		'--success': '#2fbf71',
		'--warning': '#f5b041',
		'--danger': '#ff8a80',
		'--info': '#8cc8ff'
	}
};

export const themeLabels = {
	dark: 'Graphite',
	light: 'Paper',
	pomodoro: 'Tomato'
};

export const DEFAULT_THEME = 'dark';
