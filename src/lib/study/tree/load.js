// Data for the Study map. Titles come first (small); a node's notes load when it is opened.
// Until the notes are imported into study_tree_nodes (scripts/vault-to-tree.mjs), the map
// shows the committed outline: the same tree, titles only.
import { supabase } from '$lib/supabase';
import outline from './outline.json';

const COLS = 'node_key,parent_key,course,kind,title,position';

/** @returns {Promise<{ rows: any[], source: 'notes' | 'outline', reason?: string }>} */
export async function loadTree() {
	const { data, error } = await supabase.from('study_tree_nodes').select(COLS);
	if (error) return { rows: outline, source: 'outline', reason: error.message };
	if (!data?.length) return { rows: outline, source: 'outline', reason: 'empty' };
	return { rows: data, source: 'notes' };
}

const cache = new Map();
/** The notes for one node, or {} when there are none. */
export async function loadContent(key) {
	if (cache.has(key)) return cache.get(key);
	const { data, error } = await supabase
		.from('study_tree_nodes')
		.select('content')
		.eq('node_key', key)
		.maybeSingle();
	if (error) throw new Error(error.message);
	const c = data?.content ?? {};
	cache.set(key, c);
	return c;
}

/** Every subtopic's notes at once, for the swarm's study-material dots: { [node_key]: content }. */
export async function loadAllNotes() {
	const { data, error } = await supabase
		.from('study_tree_nodes')
		.select('node_key,content')
		.eq('kind', 'subtopic');
	if (error) throw new Error(error.message);
	const out = {};
	for (const r of data || []) if (r.content) out[r.node_key] = r.content;
	return out;
}
