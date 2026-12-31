// Shield on the site: load today (or decide it, if the morning job hasn't), and save taps.
// Until supabase-shield.sql is run there is nowhere to save, so taps last for this browser
// tab only (sessionStorage, ids and dates, no titles) and the page says so.
import { writable, get } from 'svelte/store';
import { supabase } from '$lib/supabase';
import { updateApplication, patchForStatus } from '$lib/career';
import { setPlanDone } from '$lib/today';
import { loadContext, loadContents, decide } from './context.js';
import { liveStatus, shouldRecompose, canPick, zoned } from './engine.js';
import { design } from './design.js';
import { sha256 } from './sha.js';

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const tabKey = (uid) => `ph_shield_${uid}`;
const readTab = (uid) => {
	try {
		return JSON.parse(sessionStorage.getItem(tabKey(uid)) ?? '[]');
	} catch {
		return [];
	}
};

export function createShield(userId) {
	const state = writable({
		status: 'loading',
		error: '',
		day: null,
		live: null,
		ctx: null,
		saved: true
	});
	const show = (ctx, day, extra = {}) =>
		state.set({
			status: 'ready',
			error: '',
			day,
			ctx,
			live: liveStatus(day, ctx),
			saved: ctx.setUp,
			...extra
		});

	async function load() {
		try {
			const ctx = await loadContext(supabase, { timeZone, extraMarks: readTab(userId) });
			let day = ctx.saved;
			if (shouldRecompose(day, ctx)) {
				day = await decide(supabase, ctx, { design });
				if (ctx.setUp) {
					const { error } = await supabase
						.from('shield_days')
						.upsert({ date: day.date, plan: day, made_by: 'site' }, { onConflict: 'user_id,date' });
					if (error) throw new Error(error.message);
				}
			}
			const need = [...day.lessons, ...day.recall, day.floor.find((f) => f.from)?.from]
				.filter(Boolean)
				.map((l) => l.key)
				.filter((k) => !ctx.contents[k]);
			Object.assign(ctx.contents, await loadContents(supabase, [...new Set(need)]));
			show(ctx, day);
		} catch (e) {
			state.update((s) => ({ ...s, status: s.day ? 'ready' : 'error', error: e.message }));
			if (get(state).day) throw e;
		}
	}

	async function mark(ref, kind, on) {
		const { ctx, day } = get(state);
		const before = ctx.marks;
		const same = (m) => m.date === day.date && m.ref === ref && m.mark === kind;
		ctx.marks = on
			? [...before.filter((m) => !same(m)), { date: day.date, ref, mark: kind }]
			: before.filter((m) => !same(m));
		show(ctx, day);
		try {
			if (!ctx.setUp) {
				const tab = readTab(userId).filter((m) => !same(m));
				if (on) tab.push({ date: day.date, ref, mark: kind });
				sessionStorage.setItem(tabKey(userId), JSON.stringify(tab));
				return;
			}
			const q = on
				? supabase
						.from('shield_marks')
						.upsert({ date: day.date, ref, mark: kind }, { onConflict: 'user_id,date,ref,mark' })
				: supabase
						.from('shield_marks')
						.delete()
						.eq('date', day.date)
						.eq('ref', ref)
						.eq('mark', kind);
			const { error } = await q;
			if (error) throw new Error(error.message);
		} catch (e) {
			ctx.marks = before;
			show(ctx, day);
			throw e;
		}
	}

	/** Tick or untick. Applying and training are written where they belong, not just here. */
	async function setDone(ref, on) {
		const { ctx, day } = get(state);
		const f = day.floor.find((x) => x.ref === ref);
		if (ref === 'apply' && f?.app) {
			const app = ctx.apps.find((a) => a.id === f.app.id);
			if (app && on !== !!app.applied_on) {
				const row = await updateApplication(
					app.id,
					patchForStatus(app, on ? 'applied' : 'to_apply', day.date)
				);
				ctx.apps = ctx.apps.map((a) => (a.id === app.id ? { ...a, ...row } : a));
			}
		}
		// an easy swap doesn't tick the planned session: it wasn't done
		if (ref === 'train' && f?.plan?.length && !f.easy)
			for (const id of f.plan) {
				await setPlanDone(id, on);
				ctx.training = ctx.training.map((t) => (t.id === id ? { ...t, done: on } : t));
			}
		await mark(ref, 'done', on);
		window.dispatchEvent(new Event('shieldchange')); // the rest of Today reads the same rows
	}
	async function pick(ref, on) {
		const { day, live } = get(state);
		if (on) {
			const c = canPick(day, live.picked, ref);
			if (!c.ok) throw new Error(c.why);
		}
		await mark(ref, 'picked', on);
	}
	/** Only Jeff drops something, and it can be undone. */
	const drop = (ref, on = true) => mark(ref, 'dropped', on);

	/** Save a changed day (moved blocks). */
	async function savePlan(plan) {
		const { ctx, day: before } = get(state);
		show(ctx, plan);
		if (!ctx.setUp) return;
		const { error } = await supabase.from('shield_days').update({ plan }).eq('date', plan.date);
		if (error) {
			show(ctx, before);
			throw new Error(error.message);
		}
	}

	return { subscribe: state.subscribe, load, setDone, pick, drop, mark, savePlan };
}

export { zoned };
export * from './engine.js';
export { toLesson, lessonSteps } from './lesson.js';

/** A new private calendar link. The key is made here and only its hash is saved. */
export async function newFeedLink() {
	const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
	const { error } = await supabase
		.from('shield_feeds')
		.upsert(
			{ token_hash: await sha256(key), created_at: new Date().toISOString(), last_read_at: null },
			{ onConflict: 'user_id' }
		);
	if (error) throw new Error(error.message);
	return `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/shield-feed?key=${key}`;
}
export async function feedStatus() {
	const { data, error } = await supabase
		.from('shield_feeds')
		.select('created_at,last_read_at')
		.maybeSingle();
	return error ? null : data;
}
