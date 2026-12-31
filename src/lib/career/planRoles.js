// The 40 roles from the "Summer 2027 internship plan" doc (Simplify list, checked Dec 30 2026),
// in the doc's order. The Career page adds any that are missing on load, so nothing is typed in,
// and refreshes plan rows you haven't touched yet when this list changes (src/lib/career/index.js).
// source_key keeps it to one row per role; never change a key.
//
// Grad date is June 2029, so only the 16 "Best bets" start as to apply. Roles that want 2028 grads,
// say no sponsorship, or look closed to F-1 start as skipped under a "Held: ..." category: they
// stay out of Morning applications but remain in the log, one tap from To apply.
// cpt_note is the doc's visa and grad terms; fit and talking_points are drafted from Jeff's
// resume and projects: edit freely.
export const PLAN_ROLES = [
	{
		"source_key": "plan:loop:ai-software-engineer-intern",
		"company": "Loop",
		"role": "AI Software Engineer Intern",
		"url": "https://ats.rippling.com/loop/jobs/16667b24-c2c9-4d08-813c-00a8339ae706",
		"location": "SF (also NYC, Chicago)",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "“May provide employment visa sponsorship.” Start full time in 2028 or 2029",
		"fit": "An AI software role where agents and automation are the product.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"Python, C++, JavaScript and SQL",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:netic:software-engineer-intern",
		"company": "Netic",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/netic/4fdf0ad2-7cc7-465d-8045-80adf42e90f1/application?embed=true",
		"location": "SF",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Form says they may support sponsorship. Asks your grad date, no window set",
		"fit": "An AI startup software role where a small team ships fast.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Shipping on your own, end to end"
		]
	},
	{
		"source_key": "plan:kira-learning:ai-research-engineer-intern-ai-for-education",
		"company": "Kira Learning",
		"role": "AI Research Engineer Intern (AI for education)",
		"url": "https://jobs.ashbyhq.com/kira/d2bdaa5d-e8b1-4605-b23c-e34019611e5e/application?embed=true",
		"location": "NYC or SF",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Must be authorized for the internship, which CPT covers. Part time, 12 weeks; one track builds a skills knowledge graph",
		"fit": "AI tools for education: your teaching jobs and your learning tools fit this better than almost any other role on the list.",
		"talking_points": [
			"The study topic tree on project-hubs.com: 102 notes turned into a clickable map",
			"Teaching C++ algorithms at TCTM (promoted from TA to instructor in a month) and tutoring at UCI's Quantitative Learning Hub",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI"
		]
	},
	{
		"source_key": "plan:microsoft:software-engineer-intern-coreai",
		"company": "Microsoft",
		"role": "Software Engineer Intern, CoreAI",
		"url": "https://apply.careers.microsoft.com/careers/job/1970393557114913",
		"location": "SF, Redmond, NYC",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Asks about sponsorship. Needs one term left after the internship",
		"fit": "CoreAI builds the tools behind Copilot and AI agents, which is the kind of work your ProjectHub agents do on a small scale.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:amazon:front-end-engineer-intern",
		"company": "Amazon",
		"role": "Front-End Engineer Intern",
		"url": "https://amazon.jobs/en/jobs/10609992/front-end-engineer-internship-2027-us",
		"location": "Seattle, Bellevue, Chicago",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "US school required. Degree between Oct 2027 and Dec 2030",
		"fit": "A front-end role, and most of what you have shipped is front-end: two live SvelteKit sites.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"Svelte, JavaScript, HTML and CSS, plus data dashboards"
		]
	},
	{
		"source_key": "plan:rivian-and-vw-group-technologies:software-engineer-intern-connected-systems",
		"company": "Rivian and VW Group Technologies",
		"role": "Software Engineer Intern, Connected Systems",
		"url": "https://jobs.ashbyhq.com/rivianvw.tech/220a440e-5298-4450-a00d-a4fb6391c1d6/application?embed=true",
		"location": "Irvine or Palo Alto, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Form accepts F-1 work authorization. Needs 1 more term after. Runs into mid-December, so it overlaps fall quarter",
		"fit": "Connected vehicle software with an Irvine option, a short drive from UCI.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Being local to Irvine"
		]
	},
	{
		"source_key": "plan:tinder:backend-engineer-intern",
		"company": "Tinder",
		"role": "Backend Engineer Intern",
		"url": "https://jobs.lever.co/matchgroup/54a814d1-9a73-43d7-a266-c933ffd99ce3/apply",
		"location": "Palo Alto, LA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Asks about sponsorship; F-1 students answer yes. Asks grad year, no window set",
		"fit": "A backend role in LA, close to home, and the form treats F-1 students fairly (answer yes to sponsorship).",
		"talking_points": [
			"ProjectHub's Supabase backend: Postgres tables, row-level security, multi-user accounts",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:zoox:software-engineer-intern-software-systems",
		"company": "Zoox",
		"role": "Software Engineer Intern, Software Systems",
		"url": "https://jobs.lever.co/zoox/8b32157b-ab44-4078-85ea-1d8d7b747a20/apply",
		"location": "Foster City, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Asks your citizenship. Asks grad date, no window set",
		"fit": "Software systems work on self-driving cars, where algorithms and careful code matter more than any one framework.",
		"talking_points": [
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"C++ as your first language, from CSP and NOIP awards in China",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software"
		]
	},
	{
		"source_key": "plan:tiktok:software-engineer-intern-video-on-demand-algorithm",
		"company": "TikTok",
		"role": "Software Engineer Intern, Video-on-Demand Algorithm",
		"url": "https://lifeattiktok.com/search/7670281449669790005",
		"location": "San Jose, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "None stated. Current students",
		"fit": "A video recommendation algorithm team, which fits your algorithms background and your Mandarin.",
		"talking_points": [
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Fluent Mandarin and English",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software"
		]
	},
	{
		"source_key": "plan:western-digital:software-engineering-intern",
		"company": "Western Digital",
		"role": "Software Engineering Intern",
		"url": "https://jobs.smartrecruiters.com/WesternDigital/744000160975819",
		"location": "San Jose (teams in Irvine too)",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "None stated. Current students. Likely closes Jan 20, 2027",
		"closes_on": "2027-01-20",
		"fit": "A software intern role with an Irvine site, good for a local summer.",
		"talking_points": [
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"C++ and C, plus Python",
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security"
		]
	},
	{
		"source_key": "plan:corsair:ai-automation-intern",
		"company": "Corsair",
		"role": "AI & Automation Intern",
		"url": "https://edix.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/9068",
		"location": "Milpitas, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "“Legally authorized to work in the United States.” Needs a term left after. Apply by Jan 31, 2027",
		"closes_on": "2027-01-31",
		"fit": "An AI and automation internship, the same thing you build in ProjectHub.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"Python, C++, JavaScript and SQL",
			"Automating your own routines: study plans, training posts, nightly builds"
		]
	},
	{
		"source_key": "plan:vital-lyfe:software-engineer-intern",
		"company": "Vital Lyfe",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/vital-lyfe/5b5e7e6d-d59e-410b-9a7f-619717c3c942/application?embed=true",
		"location": "Torrance, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Form lets you say you need sponsorship. No grad window",
		"fit": "A software role in Torrance, an easy drive from Irvine.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Being in Southern California"
		]
	},
	{
		"source_key": "plan:gofundme:software-engineer-intern",
		"company": "GoFundMe",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/gofundme/jobs/8380406",
		"location": "SF",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Asks about sponsorship. The form has you type your name to confirm it’s true, so that step is yours",
		"fit": "Software for a product people use when it matters, with a broad intern role.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:winklevoss-capital:software-engineer-intern",
		"company": "Winklevoss Capital",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/winklevosscapital/993a02c3-0169-40e9-90d9-89ab73a4ec28/application?embed=true",
		"location": "NYC",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Asks about sponsorship. Current students",
		"fit": "Software at an investment firm in New York.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:los-angeles-capital:global-trading-intern",
		"company": "Los Angeles Capital",
		"role": "Global Trading Intern",
		"url": "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=4b4de8fd-ec2b-4b8c-b39d-cc22c7092625&jobId=9201071660235_30&requisitionId=9201071660235_30",
		"location": "LA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "None stated. Undergrads in a quant field",
		"fit": "A quant asset manager in LA: a trading internship close to home, right on your quant goal.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:schneider-electric:software-engineer-intern",
		"company": "Schneider Electric",
		"role": "Software Engineer Intern",
		"url": "https://se.jibeapply.com/jobs/149665?icims=1&lang=en-us",
		"location": "Irvine, CA",
		"category": "Best bets",
		"status": "to_apply",
		"cpt_note": "Page wouldn’t load; not checked",
		"fit": "Based in Irvine, so it could be a local summer with no move.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Python, C++, JavaScript and SQL",
			"Being local to Irvine"
		]
	},
	{
		"source_key": "plan:tesla:software-engineer-intern-integration-tools",
		"company": "Tesla",
		"role": "Software Engineer Intern, Integration Tools",
		"url": "https://www.tesla.com/careers/search/job/293543",
		"location": "Palo Alto, CA",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Aug 2027 to Aug 2028 (names CPT). Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Integration tools: internal software that engineers rely on, close to the automation side of ProjectHub.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"Python, C++, JavaScript and SQL",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:rubrik:software-engineering-intern",
		"company": "Rubrik",
		"role": "Software Engineering Intern",
		"url": "https://www.rubrik.com/company/careers/departments/job.8187334?gh_jid=8187334",
		"location": "Palo Alto, CA",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Dec 2027 or Spring 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "A general software internship that wants students graduating in Dec 2027 or Spring 2028, and its form asks about sponsorship without ruling it out.",
		"talking_points": [
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security"
		]
	},
	{
		"source_key": "plan:moloco:software-engineer-intern",
		"company": "Moloco",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/moloco/jobs/8220100003",
		"location": "Menlo Park, Seattle",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: By Jun 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Machine learning for ads, which mixes software, data and economics.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:handshake:software-engineer-intern",
		"company": "Handshake",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/handshake/6741d7db-47e5-4ccf-835c-0abb2d03d774/application?embed=true",
		"location": "SF",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Spring 2027 to Spring 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Handshake is a career platform for students, and you are its user: you know the problem it solves.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"What students need from a job platform, from your own search",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:benchling:software-engineer-intern-software-for-scientists",
		"company": "Benchling",
		"role": "Software Engineer Intern (software for scientists)",
		"url": "https://jobs.ashbyhq.com/benchling/96370d1b-d35e-446b-8e26-dce088860099/application?embed=true",
		"location": "SF",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Dec 2027 to Summer 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Software for scientists, which matches your goal of building tools that help research.",
		"talking_points": [
			"The study topic tree on project-hubs.com: 102 notes turned into a clickable map",
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Building tools for research and teaching"
		]
	},
	{
		"source_key": "plan:notion:software-engineering-intern-full-stack",
		"company": "Notion",
		"role": "Software Engineering Intern, Full Stack",
		"url": "https://jobs.ashbyhq.com/notion/43ffba97-b64a-4c6a-ac13-c803253c9413/application?embed=true",
		"location": "SF",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Before Summer 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Full-stack work on a notes and productivity tool, the same kind of product as ProjectHub.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"The study topic tree on project-hubs.com: 102 notes turned into a clickable map",
			"Why you care about productivity tools: you built one for yourself"
		]
	},
	{
		"source_key": "plan:atoms:software-engineer-intern",
		"company": "Atoms",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/cssmerge/jobs/8963704002",
		"location": "LA, SF, Seattle, NYC",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Fall 2027 to Summer 2028, and a 3.7 GPA minimum. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "A software intern role with an LA option.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:schonfeld:software-engineer-intern",
		"company": "Schonfeld",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/schonfeld/jobs/8498389",
		"location": "Greenwich, CT",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Form asks if you graduate Jan to Summer 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "A hedge fund software role: the quant fintech path you want.",
		"talking_points": [
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"C++ and Python"
		]
	},
	{
		"source_key": "plan:schonfeld:quantitative-research-intern",
		"company": "Schonfeld",
		"role": "Quantitative Research Intern",
		"url": "https://job-boards.greenhouse.io/schonfeld/jobs/8498386",
		"location": "Greenwich, CT",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Same question, marked optional. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Quant research: your econ, probability and statistics are the core of the job.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:octaura:data-engineer-intern",
		"company": "Octaura",
		"role": "Data Engineer Intern",
		"url": "https://job-boards.greenhouse.io/octaura/jobs/4662934007",
		"location": "NYC",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Dec 2027 to May 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Data engineering at a fintech trading platform.",
		"talking_points": [
			"SQL and Postgres from ProjectHub's Supabase backend",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:teza-technologies:quantitative-research-intern",
		"company": "Teza Technologies",
		"role": "Quantitative Research Intern",
		"url": "https://jobs.ashbyhq.com/teza-technologies/97aa06da-19b6-4baf-b8e4-4cd3b7f229b8/application?embed=true",
		"location": "Austin, TX",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: 2027 to early 2028. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Quant research at a quant trading firm.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:merqube:financial-engineering-intern",
		"company": "MerQube",
		"role": "Financial Engineering Intern",
		"url": "https://job-boards.greenhouse.io/merqube/jobs/4734604006",
		"location": "NYC",
		"category": "Held: wants 2028 grads",
		"status": "skipped",
		"cpt_note": "Grad window: Students “nearing completion”. Apply only if the recruiter says a June 2029 grad is fine.",
		"fit": "Financial engineering: building index and market data tools in code.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI"
		]
	},
	{
		"source_key": "plan:snap:software-engineer-intern",
		"company": "Snap",
		"role": "Software Engineer Intern",
		"url": "https://snapchat.wd1.myworkdayjobs.com/sourced/job/Los-Angeles-California/Software-Engineer-Intern--Summer-2027_H127SWEI",
		"location": "LA, NYC, Bellevue, Sunnyvale",
		"category": "Held: no sponsorship",
		"status": "skipped",
		"cpt_note": "“Visa sponsorship is not available.” Grad Dec 2027 to Spring 2028",
		"fit": "A large software intern class in LA and other offices, open to many backgrounds.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Building for people who use your app every day"
		]
	},
	{
		"source_key": "plan:pinterest:software-engineer-intern-ai-enablement",
		"company": "Pinterest",
		"role": "Software Engineer Intern, AI Enablement",
		"url": "https://www.pinterestcareers.com/jobs/?gh_jid=8443043",
		"location": "Remote in US",
		"category": "Held: no sponsorship",
		"status": "skipped",
		"cpt_note": "No sponsorship; must already be authorized to work full time. Grad by Jun 2028",
		"fit": "An AI enablement team, close to your AI automation interest. The posting says no sponsorship, so ask the recruiter about CPT before you spend time on it.",
		"talking_points": [
			"ProjectHub's AI agents: they run tasks overnight and report what they built each morning",
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Ask about CPT before applying"
		]
	},
	{
		"source_key": "plan:stand-insurance:applied-science-software-engineer-intern",
		"company": "Stand Insurance",
		"role": "Applied Science Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/standinsurance/3b895f53-9bb3-4b0f-a6da-6745a7736f58/application?embed=true",
		"location": "SF",
		"category": "Held: no sponsorship",
		"status": "skipped",
		"cpt_note": "“Does not sponsor new work visas.” Grad Dec 2027 to Jun 2028. Closes Feb 1, 2027",
		"closes_on": "2027-02-01",
		"fit": "Applied science software: models plus code, where statistics matters.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:riot-games:data-engineer-intern",
		"company": "Riot Games",
		"role": "Data Engineer Intern",
		"url": "https://www.riotgames.com/en/work-with-us/job/8356716?gh_jid=8356716",
		"location": "Remote in US",
		"category": "Held: no sponsorship",
		"status": "skipped",
		"cpt_note": "“Not eligible for visa sponsorship.” Grad 2028. Closes Jan 4, 2027",
		"closes_on": "2027-01-04",
		"fit": "A remote data engineering role at a game company, and you play games.",
		"talking_points": [
			"SQL and Postgres from ProjectHub's Supabase backend",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:addepar:software-engineer-intern",
		"company": "Addepar",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/addepar1/jobs/8927531002",
		"location": "NYC",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "Bars applicants who need F-1/OPT sponsorship",
		"fit": "Software for wealth and investment data, a fintech mix of your two majors.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:addepar:data-engineer-intern",
		"company": "Addepar",
		"role": "Data Engineer Intern",
		"url": "https://job-boards.greenhouse.io/addepar1/jobs/8910327002",
		"location": "NYC",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "Same as above",
		"fit": "Data engineering on investment data, using both majors.",
		"talking_points": [
			"SQL and Postgres from ProjectHub's Supabase backend",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:imc-trading:research-analyst-intern",
		"company": "IMC Trading",
		"role": "Research Analyst Intern",
		"url": "https://job-boards.eu.greenhouse.io/imc/jobs/4823946101",
		"location": "Chicago, IL",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "No sponsorship, and lists F-1 OPT as sponsorship",
		"fit": "A research analyst role at a trading firm, right on your quant goal.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:icapital:post-investments-technology-intern",
		"company": "iCapital",
		"role": "Post-Investments Technology Intern",
		"url": "https://job-boards.greenhouse.io/icapitalnetwork/jobs/8958702002",
		"location": "NYC",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "No employment-based sponsorship “of any type”",
		"fit": "Investment technology at a fintech firm.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:iconiq-capital:engineering-intern",
		"company": "ICONIQ Capital",
		"role": "Engineering Intern",
		"url": "https://job-boards.greenhouse.io/iconiqhandshake/jobs/8394060",
		"location": "SF",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "Needs work authorization “now and in the future”",
		"fit": "An engineering internship at an investment firm.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:siemens:software-engineer-intern-product-engineering-software",
		"company": "Siemens",
		"role": "Software Engineer Intern, Product Engineering Software",
		"url": "https://siemens.avature.net/en_US/externaljobs/JobDetail/532917",
		"location": "Costa Mesa, CA",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "Needs no “current or future” sponsorship",
		"fit": "Product engineering software in Costa Mesa, right next to UCI.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"Python, C++, JavaScript and SQL",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	},
	{
		"source_key": "plan:first-resonance:software-engineer-intern-platform",
		"company": "First Resonance",
		"role": "Software Engineer Intern, Platform",
		"url": "https://jobs.ashbyhq.com/first-resonance/0c88b508-432d-442d-aa5f-486e08aaf5a7/application?embed=true",
		"location": "LA",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "US persons only, for export-control rules",
		"fit": "Platform software for manufacturing, in LA.",
		"talking_points": [
			"ProjectHub (project-hubs.com): a full-stack SvelteKit + Supabase app you use every day, with multi-user accounts and row-level security",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams",
			"Python, C++, JavaScript and SQL"
		]
	},
	{
		"source_key": "plan:engelhart:quantitative-research-intern",
		"company": "Engelhart",
		"role": "Quantitative Research Intern",
		"url": "https://job-boards.greenhouse.io/engelhart/jobs/8267059",
		"location": "Houston, TX",
		"category": "Held: likely closed to F-1",
		"status": "skipped",
		"cpt_note": "Needs a finished Master’s or PhD, and no visa sponsorship",
		"fit": "Quant research at a commodities trading firm.",
		"talking_points": [
			"Double major in CS and Quantitative Economics: probability, statistics and econometrics next to software",
			"QuanTrains (quantrains.com): timed quant-interview drills with precise timing and a low-latency UI",
			"400+ problems on Codeforces and Luogu, and ICPC SoCal 23rd of 88 teams"
		]
	}
];
