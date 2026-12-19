<script>
	// In-page time picker (15-minute slots) used instead of <input type="time">. value is 'HH:MM'.
	import Picker from './Picker.svelte';
	export let value = '';
	export let step = 15;
	export let label = '';
	export let size = 'md';
	const pad = (n) => String(n).padStart(2, '0');
	const fmt = (h, m) => new Date(2024, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
	let options = [];
	$: {
		options = [];
		for (let t = 0; t < 1440; t += step) options.push({ value: `${pad(Math.floor(t / 60))}:${pad(t % 60)}`, label: fmt(Math.floor(t / 60), t % 60) });
		const v = (value || '').slice(0, 5);
		if (v && !options.some((o) => o.value === v)) {
			options.push({ value: v, label: fmt(+v.slice(0, 2), +v.slice(3, 5)) });
			options.sort((a, b) => a.value.localeCompare(b.value));
		}
	}
	$: norm = (value || '').slice(0, 5);
</script>

<Picker value={norm} {options} {label} {size} placeholder="Pick a time" on:change={(e) => (value = e.detail)} on:change />
