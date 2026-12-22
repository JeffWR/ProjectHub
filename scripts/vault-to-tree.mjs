#!/usr/bin/env node
// Builds the Study map from the research notes in the Obsidian vault.
//
//   node scripts/vault-to-tree.mjs [--vault <folder>] [--courses "Stats 120B,CS 161,CS 171"]
//        [--sql <file>] [--json <file>] [--outline <file>]
//
// --vault    folder that holds one folder per course, each with Research/00 Plan.md
//            (default: ~/Documents/Operation Silverkey/Third Year @UCI/Winter)
// --sql      write an upsert for public.study_tree_nodes (paste in the Supabase SQL
//            editor, or run with psql). Holds the full notes: keep it out of git.
// --json     write the full nodes as JSON (same privacy note)
// --outline  write titles only (no note text), safe to commit: the page shows this
//            outline until the notes are imported.
//
// A ready-made study session folder next to Research (e.g. "Stats 120B/01 Random
// Variables/") is attached to the subtopic with the same file name.
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { buildCourse } from '../src/lib/study/tree/vault.js';

const args = Object.fromEntries(
	process.argv
		.slice(2)
		.reduce((a, x, i, all) => (x.startsWith('--') ? [...a, [x.slice(2), all[i + 1]]] : a), [])
);
const vault = args.vault ?? join(homedir(), 'Documents/Operation Silverkey/Third Year @UCI/Winter');
const courses = (args.courses ?? 'Stats 120B,CS 161,CS 171').split(',').map((s) => s.trim());

const mdFiles = (dir) =>
	existsSync(dir) ? readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.md')) : [];

const all = [];
for (const course of courses) {
	const dir = join(vault, course, 'Research');
	const planFile = mdFiles(dir).find((f) => /^00 plan\.md$/i.test(f));
	if (!planFile) {
		console.error(`skip ${course}: no Research/00 Plan.md in ${dir}`);
		continue;
	}
	const notes = Object.fromEntries(
		mdFiles(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')])
	);
	// session folders: <Course>/<same name as a research note>/*.md
	const sessions = {};
	for (const f of Object.keys(notes)) {
		const sdir = join(vault, course, f.replace(/\.md$/i, ''));
		if (existsSync(sdir) && statSync(sdir).isDirectory()) {
			sessions[f.replace(/\.md$/i, '')] = mdFiles(sdir)
				.sort()
				.map((name) => ({
					name: name.replace(/\.md$/i, ''),
					md: readFileSync(join(sdir, name), 'utf8')
				}));
		}
	}
	const { nodes, missing } = buildCourse(course, { plan: notes[planFile], notes, sessions });
	nodes[0].position = courses.indexOf(course); // courses sit round the map in the order given
	if (missing.length)
		console.error(`${course}: plan names notes that are missing: ${missing.join(', ')}`);
	console.error(`${course}: ${nodes.length} nodes`);
	all.push(...nodes);
}

if (!all.length) process.exit(1);

if (args.json) writeFileSync(args.json, JSON.stringify(all, null, '\t'));
if (args.outline) {
	const outline = all.map(({ node_key, parent_key, course, kind, title, position }) => ({
		node_key,
		parent_key,
		course,
		kind,
		title,
		position
	}));
	writeFileSync(args.outline, JSON.stringify(outline, null, '\t') + '\n');
}
if (args.sql) {
	const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
	const owner = '(select user_id from public.hq_owners order by added_at limit 1)';
	const rows = all.map(
		(n) =>
			`(${owner}, ${q(n.node_key)}, ${q(n.parent_key)}, ${q(n.course)}, ${q(n.kind)}, ${q(n.title)}, ${n.position}, ${q(JSON.stringify(n.content))}::jsonb, 'vault')`
	);
	const keys = all.map((n) => q(n.node_key)).join(', ');
	const courseList = [...new Set(all.map((n) => q(n.course)))].join(', ');
	const sql = `-- Study map notes from the vault (${new Date().toISOString()}). Private: do not commit.
begin;
insert into public.study_tree_nodes (user_id, node_key, parent_key, course, kind, title, position, content, source)
values
${rows.join(',\n')}
on conflict (user_id, node_key) do update set
	parent_key = excluded.parent_key, course = excluded.course, kind = excluded.kind,
	title = excluded.title, position = excluded.position, content = excluded.content,
	source = excluded.source, updated_at = now();
-- notes removed from the vault leave the map too
delete from public.study_tree_nodes
where user_id = ${owner} and source = 'vault' and course in (${courseList}) and node_key not in (${keys});
commit;
`;
	writeFileSync(args.sql, sql);
}
console.error(`done: ${all.length} nodes`);
