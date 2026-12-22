// The agent registry: slug -> implementation id -> code. study_agents.impl picks which
// one runs, so a smarter version (an LLM agent, a Mac skill) can be added beside the
// dummy and switched on per agent without touching the core or the other agents.
import content from './content.js';
import analysis from './analysis.js';
import planner from './planner.js';
import tutor from './tutor.js';

export const AGENTS = {
	content: { 'dummy-v1': content },
	analysis: { 'dummy-v1': analysis },
	planner: { 'dummy-v1': planner },
	tutor: { 'dummy-v1': tutor }
};

export const AGENT_INFO = {
	content: { name: 'Content', job: 'Builds lessons and questions for each module.' },
	analysis: { name: 'Analysis', job: 'Reads your answers and decides when each item comes back.' },
	planner: { name: 'Planner', job: 'Picks today’s blocks across modules to fit your free time.' },
	tutor: { name: 'Tutor', job: 'Checks each answer as you give it and shows the steps.' }
};

/** Agents that run from the queue (the Tutor runs inline on the page). */
export const JOB_AGENTS = Object.keys(AGENTS).filter(
	(k) => Object.values(AGENTS[k])[0].kind === 'job'
);

export const implFor = (slug, impl) => AGENTS[slug]?.[impl] ?? null;

/** Default schedule rows for a new setup. Times are settings: change them on /study. */
export const DEFAULT_SCHEDULE = [
	{ agent: 'content', trigger: 'daily', at_time: '02:00' },
	{ agent: 'planner', trigger: 'daily', at_time: '06:00' },
	{ agent: 'analysis', trigger: 'on_results', at_time: null }
];
