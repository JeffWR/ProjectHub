import { PERSONAS, personaText } from '../../src/lib/personas.js';
import { PLAN_ROLES } from '../../src/lib/career/planRoles.js';
// Sample data for the e2e checks and screenshots. Everything here is made up.
const U = '00000000-0000-0000-0000-00000000jeff'.replace('jeff', '0001');
const now = new Date();
const iso = (d) => d.toISOString();
const daysAgo = (n, h = 7) => { const d = new Date(now); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d; };
const at = (h, m = 0, dayOffset = 0) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
let n = 0; const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

// 12 weeks of training that builds
const acts = [];
for (let w = 23; w >= 0; w--) {
  const f = 0.5 + (23 - w) * 0.025 * (w % 4 === 0 && w > 0 ? 0.6 : 1);
  const plan = [[1,'swim',45*60,2200,'CSS intervals 10x100'],[2,'bike',75*60,38000,'Sweet-spot 3x12'],[3,'run',50*60,9500,'Tempo run'],[4,'swim',40*60,2000,'Technique + pull'],[5,'bike',150*60,72000,'Long ride, Zone 2'],[6,'run',85*60,16000,'Long run'],[0,'strength',35*60,0,'Core + hips']];
  for (const [dow, sport, secs, m, name] of plan) {
    const d = daysAgo(w * 7 + ((now.getDay() - dow + 7) % 7));
    if (d > now) continue;
    acts.push({ id: id(), user_id: U, strava_id: sport === 'strength' ? null : 1000 + acts.length, sport, name, start: iso(d), moving_time_s: Math.round(secs * f), distance_m: Math.round(m * f), elevation_m: 120, avg_hr: sport === 'swim' ? null : 138 + (acts.length % 9), avg_power: sport === 'bike' ? 182 : null, tss_est: Math.round(secs * f / 3600 * 62) });
  }
}
acts.sort((a, b) => b.start.localeCompare(a.start));
const sun = new Date(now); sun.setDate(now.getDate() - now.getDay());
const wd = (i) => { const d = new Date(sun); d.setDate(sun.getDate() + i); return localDay(d); };

// A made-up hilly loop, as the strava-sync function's ?action=track answers it
export const track = (() => {
  const t = { x: [], y: [], a: [], v: [], d: [], h: [] };
  for (let i = 0; i < 200; i++) {
    const r = (i / 199) * 2 * Math.PI;
    t.x.push(Math.round(2000 * Math.cos(r) + 500 * Math.cos(3 * r)));
    t.y.push(Math.round(1400 * Math.sin(r) + 300 * Math.sin(2 * r)));
    t.a.push(+(60 + 45 * Math.sin(2 * r) + 12 * Math.sin(7 * r)).toFixed(1));
    t.v.push(+(3.3 - 0.4 * Math.cos(2 * r)).toFixed(2));
    t.d.push(Math.round((i / 199) * 12400));
    t.h.push(Math.round(138 + 30 * Math.sin(r / 2) + 8 * Math.sin(2 * r)));
  }
  return t;
})();

// The plan's 40 roles, a few already moving: sent today, a follow-up due, an interview, a no.
const career = PLAN_ROLES.map((r, i) => ({ id: `car-${i}`, user_id: U, source: 'plan', position: i, status: 'to_apply', applied_on: null, follow_up: null, referral: '', created_at: iso(daysAgo(2)), ...r }));
Object.assign(career[0], { status: 'applied', applied_on: localDay(now), follow_up: localDay(daysAgo(-7)) });
Object.assign(career[1], { status: 'applied', applied_on: localDay(daysAgo(9)), follow_up: localDay(daysAgo(2)) });
Object.assign(career[2], { status: 'interview', applied_on: localDay(daysAgo(12)), follow_up: localDay(daysAgo(-2)), referral: 'A UCI alum' });
Object.assign(career[3], { status: 'rejected', applied_on: localDay(daysAgo(20)) });

// A small made-up course tree in the shape of the imported notes.
const note = (what) => ({
  solves: `${what} in one line: the average of $n$ samples has standard error $\\sigma/\\sqrt{n}$.`,
  video: { url: 'https://www.youtube.com/watch?v=sample', title: `${what}, explained`, channel: 'Sample Channel', timestamp: null, note: null },
  visual: null, reading: 'Sample textbook, chapter 1', lecture: null, intro: null,
  sections: [{ heading: 'The idea', md: `${what} starts from a sample.\n\n$$\\bar{x} = \\frac{1}{n}\\sum_{i=1}^n x_i$$\n\n- First, collect.\n- Then, average.` }],
  problems: `**Problem 1 [SAMPLE].** Find the mean of 2, 4 and 6 (${what}).\n\n**Solution.** It is $\\frac{12}{3} = 4$.\n\n---\n\n**Problem 2.** What happens to the error when $n$ is four times larger?\n\n**A:** It halves.`,
  check: '**Q1.** Why average?\n**A:** It cancels noise.',
  traps: '- **Units:** keep them.'
});
const node = (course, key, parent, kind, title, position, notes) => ({ id: id(), user_id: U, course, node_key: key, parent_key: parent, kind, title, position, content: notes ? note(title) : {}, solves: notes ? note(title).solves : null });
const studyNodes = ['Alpha 101', 'Beta 202'].flatMap((c) => {
  const k = c.toLowerCase().replace(' ', '-');
  return [node(c, k, null, 'course', c, 0), node(c, `${k}/basics`, k, 'topic', 'Basics', 0),
    ...(c === 'Alpha 101' ? ['Averages', 'Spread', 'Sampling', 'Estimates', 'Intervals', 'Tests'] : ['Lists', 'Stacks', 'Queues', 'Trees', 'Graphs', 'Paths']).map((t, i) => node(c, `${k}/basics/${t.toLowerCase()}`, `${k}/basics`, 'subtopic', t, i, true))];
});

export const tables = {
  tasks: [], pomodoro_sessions: [],
  year_items: [
    { id: 'y1', kind: 'landmark', day: localDay(daysAgo(-3)), end_day: localDay(daysAgo(-6)), area: 'acad', title: 'Sample exam', detail: '', note: '', done: false },
    { id: 'y0', kind: 'landmark', day: localDay(daysAgo(-1)), end_day: localDay(daysAgo(-3)), area: 'usaco', title: 'Sample student contest', detail: '', note: '', done: false },
    { id: 'y2', kind: 'landmark', day: localDay(daysAgo(-40)), end_day: null, area: 'tri', title: 'Sample half marathon', detail: '7am', note: '', done: false },
    { id: 'y3', kind: 'plan', day: localDay(daysAgo(-3)), end_day: null, area: 'acad', title: 'Sample review', detail: '', note: '', done: false },
    { id: 'y4', kind: 'win', day: localDay(daysAgo(-3)), end_day: null, area: 'tri', title: 'Sample 5K', detail: '21:40', note: '', done: false }
  ],
  career_applications: career,
  hq_settings: { user_id: U, paused: false, share: 90, ceiling: 95, night_at: '23:30:00', tz: 'America/Los_Angeles' },
  hq_agents: [
    { id: 'a1', user_id: U, name: 'Coach', skill: 'research', area: 'Ironman', description: 'Training plan + weekly review', status: 'active', created_at: iso(daysAgo(4)) },
    { id: 'a2', user_id: U, name: 'Builder', skill: 'code', area: 'Projects', description: 'Builds ProjectHub features overnight', status: 'active', created_at: iso(daysAgo(4)) },
    { id: 'a3', user_id: U, name: 'Tutor', skill: 'research', area: 'Study', description: 'Exam prep plans', status: 'active', created_at: iso(daysAgo(3)) },
    { id: 'b1', user_id: U, kind: 'branch', slug: 'ironman', name: 'Ironman', color: '#f97316', icon: 'bike', priority: 5, status: 'active', pay_share: 60, connections: [{ to: 'social', gives: 'ride schedule' }], description: 'Training', created_at: iso(daysAgo(2)) },
    { id: 'b2', user_id: U, kind: 'branch', slug: 'social', name: 'Content', color: '#ec4899', icon: 'camera', priority: 4, status: 'active', pay_share: 40, connections: [], description: 'Posts', created_at: iso(daysAgo(2)) },
    { id: 'm1', user_id: U, kind: 'manager', parent_id: 'b1', slug: 'ironman-coach', name: 'Kona', title: 'Coach', color: '#f97316', icon: 'bike', status: 'active', pay_share: 30, voice: PERSONAS['ironman-coach'].voice, profile: PERSONAS['ironman-coach'].profile, persona: personaText(PERSONAS['ironman-coach'].profile), skill: 'research', max_workers: 3, created_at: iso(daysAgo(2)) },
    { id: 'm2', user_id: U, kind: 'manager', parent_id: 'b1', slug: 'ironman-data', name: 'Vector', title: 'Data analyst', color: '#f97316', icon: 'bike', status: 'active', pay_share: 30, voice: {}, persona: '', skill: 'research', max_workers: 3, created_at: iso(daysAgo(2)) },
    { id: 'm3', user_id: U, kind: 'manager', parent_id: 'b2', slug: 'social-ideas', name: 'Echo', title: 'Ideas', color: '#ec4899', icon: 'camera', status: 'active', pay_share: 40, voice: {}, persona: '', skill: 'produce', max_workers: 3, created_at: iso(daysAgo(2)) },
    { id: 'w1', user_id: U, kind: 'worker', parent_id: 'm1', slug: 'ironman-coach-review', name: 'Brick', title: 'Session reviewer', color: '#f97316', icon: 'bike', status: 'active', voice: { tts: 'ash' }, profile: PERSONAS['ironman-coach'].workers[0].profile, persona: '', skill: 'research', created_at: iso(daysAgo(2)) }
  ],
  hq_orders: [
    { id: 'o1', user_id: U, agent_id: 'a2', title: 'Build extra ProjectHub features', instructions: '', skill: 'code', priority: 1, run_after: iso(daysAgo(0, 13)), status: 'done', summary: '5 branches, 5 PRs, pitched below', spent: 41, created_at: iso(daysAgo(0, 13)), finished_at: iso(daysAgo(0, 6)) },
    { id: 'o4', user_id: U, agent_id: 'm1', parent_id: null, title: 'Check recovery vs. load', instructions: '', skill: 'research', priority: 2, run_after: iso(daysAgo(0, 1)), status: 'running', created_at: iso(daysAgo(0, 1)) },
    { id: 'o5', user_id: U, agent_id: 'w1', parent_id: 'o4', title: 'Grade Saturday long ride', instructions: '', skill: 'research', priority: 2, run_after: iso(daysAgo(0, 1)), status: 'running', created_at: iso(daysAgo(0, 1)) },
    { id: 'o2', user_id: U, agent_id: 'a1', title: 'Plan next week around Tue long ride', instructions: '', skill: 'research', priority: 2, run_after: iso(at(23, 30)), status: 'queued', created_at: iso(daysAgo(0, 8)) },
    { id: 'o3', user_id: U, agent_id: 'a3', title: 'Exam prep plan: CS 161 midterm', instructions: '', skill: 'research', priority: 2, run_after: iso(daysAgo(1)), status: 'done', summary: '10-day plan posted', spent: 6, created_at: iso(daysAgo(1)), finished_at: iso(daysAgo(1, 9)) }
  ],
  hq_rules: [
    { id: 'r1', user_id: U, kind: 'rule', text: 'Never merge. Push to branches and pitch.', agent_id: null, active: true, created_at: iso(daysAgo(4)) },
    { id: 'r2', user_id: U, kind: 'focus', text: 'Ironman base build', agent_id: null, active: true, created_at: iso(daysAgo(4)) },
    { id: 'r3', user_id: U, kind: 'focus', text: 'Film the build-in-public video', agent_id: null, active: true, created_at: iso(daysAgo(3)) },
    { id: 'r4', user_id: U, kind: 'insight', text: 'Long rides go better after a rest day', agent_id: 'a1', active: true, created_at: iso(daysAgo(2)) }
  ],
  hq_reports: [
    { id: 'p1', user_id: U, order_id: 'o1', title: 'Daily brief · Saturday', body: '• 5 ProjectHub PRs waiting for your Keep / Park / Drop\n• Training: long ride today, 2h30 Zone 2\n• Study: CS 161 HW due Monday', stop: 'done', spent: 41, read: false, created_at: iso(daysAgo(0, 6)) },
    { id: 'p2', user_id: U, order_id: 'o3', title: 'Exam prep plan: CS 161 midterm', body: '', stop: 'done', spent: 6, read: true, created_at: iso(daysAgo(1, 9)) }
  ],
  hq_devices: [{ id: 'd1', user_id: U, name: 'MacBook', last_seen: iso(new Date(now - 4 * 60000)), status: { running: false, window_pct: 12 }, created_at: iso(daysAgo(1)) }],
  // Company tree (supabase-hq-company.sql): two branches, three managers, workers as orders.
  hq_pitches: [
    { id: 'x1', user_id: U, agent: 'overnight-agent', manager_slug: 'ironman-coach', repo: '', branch: 'ironman-coach/block-2', title: 'Next week: build block 2', pitch: '', decision: 'pending', standout: false, note: '', spent: 7.5, created_at: iso(daysAgo(0, 5)),
      beats: [{ say: 'Fitness is up eleven percent in three weeks.', show: { kind: 'stat', value: '+11%', label: 'fitness since Nov 28' } }, { say: 'Two key sessions next week.', show: { kind: 'list', items: ['Tue 3h zone 2', 'Sat 4h with climbs'] } }] },
    { id: 'x2', user_id: U, agent: 'overnight-agent', manager_slug: 'social-ideas', repo: 'JeffWR/ProjectHub', branch: 'claude/reel', pr_number: 21, pr_url: '#', title: 'Reel: my AI coach planned this ride', pitch: 'Hook first\nBuild-in-public posts get 3x the saves', beats: [], decision: 'pending', standout: false, note: '', created_at: iso(daysAgo(0, 5)) },
    { id: 'x3', user_id: U, agent: 'overnight-agent', manager_slug: 'ironman-data', repo: '', branch: 'ironman-data/sync', title: 'Strava syncs every morning', pitch: 'All activities in', beats: [], decision: 'keep', standout: true, note: 'great', decided_at: iso(daysAgo(1)), created_at: iso(daysAgo(1, 5)) }
  ],
  hq_memos: [{ id: 'mm1', user_id: U, from_slug: 'ironman-coach', to_slug: 'social', body: 'Saturday 8 AM climbs: best light for filming.', created_at: iso(daysAgo(0, 6)) }],
  hq_meetings: [],
  training_settings: { user_id: U, race_name: 'Ironman (sample race)', race_date: localDay(new Date(now.getTime() + 196 * 86400000)), ftp: 215, threshold_pace: '4:45', css_pace: '1:38', max_hr: 188, goals: [{ label: 'Goal', time: 'sub 5:30', bike: '19.5 mph', run: '7.1 mph', swim: '1:55/100yd' }, { label: 'Must hit', time: 'sub 5:45', bike: '18.8 mph', run: '6.7 mph', swim: '2:00/100yd' }] },
  training_activities: acts,
  // last week, this week and the next two: one session a day, plus a race in three weeks
  training_plan: [
    ...Array.from({ length: 28 }, (_, i) => i - 7 - ((now.getDay() + 6) % 7)).map((k) => {
      const d = at(12, 0, k);
      const [sport, title, mins, notes] = [
        ['run', 'Long run 10 mi', 90, 'Easy pace, fuel every 30 minutes.'], ['swim', 'CSS 10x100', 45, '15 seconds rest.'], ['bike', 'Key: Sweet spot 3x12', 75, '15 minutes warm-up, 5 easy between.'],
        ['run', 'Key: Tempo run 6 mi', 50, 'Middle 4 mi at threshold.'], ['swim', 'Technique + pull', 40, ''], ['bike', 'Long ride', 150, 'Zone 2.'], ['strength', 'Core + hips', 35, 'No weights overhead.']
      ][d.getDay()];
      return { id: id(), user_id: U, date: localDay(d), sport, title, target_minutes: mins, target_tss: Math.round(mins * 0.9), notes, done: k < 0 };
    }),
    { id: id(), user_id: U, date: localDay(at(12, 0, 23)), sport: 'run', title: 'Race: Sample Half', target_minutes: 100, target_tss: 120, notes: 'Start controlled.', done: false }
  ],
  study_courses: [
    { id: 'c1', user_id: U, code: 'CS 161', name: 'Design & Analysis of Algorithms', term: 'Winter 2027', color: '#7b8cde', created_at: iso(daysAgo(5)) },
    { id: 'c2', user_id: U, code: 'STATS 67', name: 'Intro to Probability', term: 'Winter 2027', color: '#f59e0b', created_at: iso(daysAgo(5)) },
    { id: 'c3', user_id: U, code: 'WRITING 39C', name: 'Argument & Research', term: 'Winter 2027', color: '#34d399', created_at: iso(daysAgo(5)) }
  ],
  study_deadlines: [
    ['c1','HW 3: greedy + DP','hw',2,10],['c2','Quiz 2','quiz',3,5],['c1','Midterm','exam',9,25],['c3','Research proposal','project',6,15],['c2','Problem set 4','hw',5,8],['c3','Annotated bibliography','hw',13,10]
  ].map(([course_id, title, kind, d, weight]) => ({ id: id(), user_id: U, course_id, title, kind, due: iso(at(23, 59, d)), weight, done: false, created_at: iso(daysAgo(4)) })),
  study_sessions: [
    ['c1','Dynamic programming',90,2,1],['c1','Greedy proofs',60,3,4],['c2','Conditional probability',45,4,2],['c3','Thesis outline',40,3,3],['c2','Bayes rule',50,2,7],['c1','Graph algorithms',70,4,8]
  ].map(([course_id, topic, minutes, confidence, d]) => ({ id: id(), user_id: U, course_id, topic, minutes, confidence, start: iso(daysAgo(d, 19)), created_at: iso(daysAgo(d, 20)) })),
  content_items: [
    ['Day 1: building my AI company HQ','youtube','scripted',2],['Swim CSS test explained in 60s','instagram','idea',null],['Long ride vlog: 150 km Zone 2','youtube','filmed',4],['What my overnight agent built','x','edited',1],['Brick workout POV','tiktok','idea',null],['Ironman training week 1 recap','instagram','posted',-2],['How I plan study around training','tiktok','scripted',5]
  ].map(([title, channel, status, d]) => ({ id: id(), user_id: U, title, channel, status, due: d == null ? null : iso(at(18, 0, d)), script_md: status !== 'idea' ? 'Hook: …' : null, shot_list_md: null, posted_url: status === 'posted' ? '#' : null, notes: '', created_at: iso(daysAgo(3)), updated_at: iso(daysAgo(1)) })),
  // Shield: last night's sleep and two weeks before it, three made-up lessons, two asks
  wellness_daily: Array.from({ length: 14 }, (_, i) => ({ date: localDay(daysAgo(i)), sleep_hours: 7.4, sleep_score: 80, resting_hr: 48, hrv: 70 })),
  shield_days: [], shield_marks: [],
  shield_asks: [
    { id: 'ask1', user_id: U, title: 'Review the sample report', minutes: 20, priority: 1, source: 'Coach', why: 'new block starts Monday', url: null, not_before: null, open: true, created_at: iso(daysAgo(1)) },
    { id: 'ask2', user_id: U, title: 'Edit the sample video', minutes: 200, priority: 2, source: 'Content', why: 'filmed Sunday', url: null, not_before: null, open: true, created_at: iso(daysAgo(2)) }
  ],
  study_tree_nodes: studyNodes,
  hq_events: [
    [6,30,7,45,'Swim: CSS set','training','Plan'],[9,0,10,20,'CS 161 lecture','class','Calendar'],[10,30,12,0,'Study: DP problems','study',''],[12,30,13,30,'Lunch with friends','personal',''],[15,0,16,30,'Film build-in-public video','work',''],[17,0,18,0,'Easy run 8 km','training','Plan']
  ].map(([h1,m1,h2,m2,title,kind,source]) => ({ id: id(), user_id: U, title, start: iso(at(h1,m1)), end: iso(at(h2,m2)), kind, source, created_at: iso(daysAgo(1)) }))
};

export const user = { id: U, aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: iso(daysAgo(30)) };
