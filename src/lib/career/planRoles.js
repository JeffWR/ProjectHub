// The 40 open roles from the "Summer 2027 internship plan" doc (Simplify list, Dec 30 2026).
// The Career page adds any that are missing from the log on first load, so nothing is typed in.
// source_key keeps it to one row per role, however often the page loads.
// cpt_note is the doc's "Visa and grad terms" column ("Not checked" = read the posting first).
export const PLAN_ROLES = [
	{
		"source_key": "plan:rubrik:software-engineering-intern",
		"company": "Rubrik",
		"role": "Software Engineering Intern",
		"url": "https://www.rubrik.com/company/careers/departments/job.8187334?gh_jid=8187334",
		"location": "Palo Alto, CA",
		"category": "Big tech and AI",
		"cpt_note": "Asks about sponsorship, no ban. Wants grad Dec 2027 or Spring 2028. $60 to $63/hr"
	},
	{
		"source_key": "plan:microsoft:software-engineer-intern-coreai",
		"company": "Microsoft",
		"role": "Software Engineer Intern, CoreAI",
		"url": "https://apply.careers.microsoft.com/careers/job/1970393557114913",
		"location": "SF, Redmond, NYC",
		"category": "Big tech and AI",
		"cpt_note": "Asks about sponsorship, no ban. Needs one term left after the internship"
	},
	{
		"source_key": "plan:amazon:front-end-engineer-intern",
		"company": "Amazon",
		"role": "Front-End Engineer Intern",
		"url": "https://amazon.jobs/en/jobs/10609992/front-end-engineer-internship-2027-us",
		"location": "Seattle, Bellevue, Chicago",
		"category": "Big tech and AI",
		"cpt_note": "US school required. Degree between Oct 2027 and Dec 2030"
	},
	{
		"source_key": "plan:tinder:backend-engineer-intern",
		"company": "Tinder",
		"role": "Backend Engineer Intern",
		"url": "https://jobs.lever.co/matchgroup/54a814d1-9a73-43d7-a266-c933ffd99ce3/apply",
		"location": "Palo Alto, LA",
		"category": "Big tech and AI",
		"cpt_note": "Asks about sponsorship; F-1 answers yes. No ban stated"
	},
	{
		"source_key": "plan:zoox:software-engineer-intern-software-systems",
		"company": "Zoox",
		"role": "Software Engineer Intern, Software Systems",
		"url": "https://jobs.lever.co/zoox/8b32157b-ab44-4078-85ea-1d8d7b747a20/apply",
		"location": "Foster City, CA",
		"category": "Big tech and AI",
		"cpt_note": "Asks your citizenship, no ban stated"
	},
	{
		"source_key": "plan:snap:software-engineer-intern",
		"company": "Snap",
		"role": "Software Engineer Intern",
		"url": "https://snapchat.wd1.myworkdayjobs.com/sourced/job/Los-Angeles-California/Software-Engineer-Intern--Summer-2027_H127SWEI",
		"location": "LA, NYC, Bellevue, Sunnyvale",
		"category": "Big tech and AI",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:tiktok:software-engineer-intern-video-on-demand-algorithm",
		"company": "TikTok",
		"role": "Software Engineer Intern, Video-on-Demand Algorithm",
		"url": "https://lifeattiktok.com/search/7670281449669790005",
		"location": "San Jose, CA",
		"category": "Big tech and AI",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:tesla:software-engineer-intern-integration-tools",
		"company": "Tesla",
		"role": "Software Engineer Intern, Integration Tools",
		"url": "https://www.tesla.com/careers/search/job/293543",
		"location": "Palo Alto, CA",
		"category": "Big tech and AI",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:notion:software-engineering-intern-full-stack",
		"company": "Notion",
		"role": "Software Engineering Intern, Full Stack",
		"url": "https://jobs.ashbyhq.com/notion/43ffba97-b64a-4c6a-ac13-c803253c9413/application?embed=true",
		"location": "NYC",
		"category": "Big tech and AI",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:pinterest:software-engineer-intern-ai-enablement",
		"company": "Pinterest",
		"role": "Software Engineer Intern, AI Enablement",
		"url": "https://www.pinterestcareers.com/jobs/?gh_jid=8443043",
		"location": "Remote in US",
		"category": "Big tech and AI",
		"cpt_note": "No sponsorship; must already be authorized to work full time. Grad by Jun 2028. Ask about CPT first"
	},
	{
		"source_key": "plan:schneider-electric:software-engineer-intern",
		"company": "Schneider Electric",
		"role": "Software Engineer Intern",
		"url": "https://se.jibeapply.com/jobs/149665?icims=1&lang=en-us",
		"location": "Irvine, CA",
		"category": "Near UCI (Orange County)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:rivian-and-vw-group-technologies:software-engineer-intern-connected-systems",
		"company": "Rivian and VW Group Technologies",
		"role": "Software Engineer Intern, Connected Systems",
		"url": "https://jobs.ashbyhq.com/rivianvw.tech/220a440e-5298-4450-a00d-a4fb6391c1d6/application?embed=true",
		"location": "Irvine or Palo Alto, CA",
		"category": "Near UCI (Orange County)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:siemens:software-engineer-intern-product-engineering-software",
		"company": "Siemens",
		"role": "Software Engineer Intern, Product Engineering Software",
		"url": "https://siemens.avature.net/en_US/externaljobs/JobDetail/532917",
		"location": "Costa Mesa, CA",
		"category": "Near UCI (Orange County)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:western-digital:software-engineering-intern",
		"company": "Western Digital",
		"role": "Software Engineering Intern",
		"url": "https://jobs.smartrecruiters.com/WesternDigital/744000160975819",
		"location": "Irvine and 5 other sites",
		"category": "Near UCI (Orange County)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:kira-learning:ai-research-engineer-intern-ai-for-education",
		"company": "Kira Learning",
		"role": "AI Research Engineer Intern (AI for education)",
		"url": "https://jobs.ashbyhq.com/kira/d2bdaa5d-e8b1-4605-b23c-e34019611e5e/application?embed=true",
		"location": "SF, NYC",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:handshake:software-engineer-intern",
		"company": "Handshake",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/handshake/6741d7db-47e5-4ccf-835c-0abb2d03d774/application?embed=true",
		"location": "SF",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:benchling:software-engineer-intern-software-for-scientists",
		"company": "Benchling",
		"role": "Software Engineer Intern (software for scientists)",
		"url": "https://jobs.ashbyhq.com/benchling/96370d1b-d35e-446b-8e26-dce088860099/application?embed=true",
		"location": "SF",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:loop:ai-software-engineer-intern",
		"company": "Loop",
		"role": "AI Software Engineer Intern",
		"url": "https://ats.rippling.com/loop/jobs/16667b24-c2c9-4d08-813c-00a8339ae706",
		"location": "SF (also NYC, Chicago)",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:corsair:ai-automation-intern",
		"company": "Corsair",
		"role": "AI & Automation Intern",
		"url": "https://edix.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/9068",
		"location": "Milpitas, CA",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:riot-games:data-engineer-intern",
		"company": "Riot Games",
		"role": "Data Engineer Intern",
		"url": "https://www.riotgames.com/en/work-with-us/job/8356716?gh_jid=8356716",
		"location": "Remote in US",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:atoms:software-engineer-intern",
		"company": "Atoms",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/cssmerge/jobs/8963704002",
		"location": "LA, SF, Seattle, NYC",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:first-resonance:software-engineer-intern-platform",
		"company": "First Resonance",
		"role": "Software Engineer Intern, Platform",
		"url": "https://jobs.ashbyhq.com/first-resonance/0c88b508-432d-442d-aa5f-486e08aaf5a7/application?embed=true",
		"location": "LA",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:vital-lyfe:software-engineer-intern",
		"company": "Vital Lyfe",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/vital-lyfe/5b5e7e6d-d59e-410b-9a7f-619717c3c942/application?embed=true",
		"location": "Torrance, CA",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:netic:software-engineer-intern",
		"company": "Netic",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/netic/4fdf0ad2-7cc7-465d-8045-80adf42e90f1/application?embed=true",
		"location": "SF",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:moloco:software-engineer-intern",
		"company": "Moloco",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/moloco/jobs/8220100003",
		"location": "Menlo Park, Seattle",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:gofundme:software-engineer-intern",
		"company": "GoFundMe",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/gofundme/jobs/8380406",
		"location": "SF",
		"category": "AI, automation, data and edtech (mid-size and startups)",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:los-angeles-capital:global-trading-intern",
		"company": "Los Angeles Capital",
		"role": "Global Trading Intern",
		"url": "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=4b4de8fd-ec2b-4b8c-b39d-cc22c7092625&jobId=9201071660235_30&requisitionId=9201071660235_30",
		"location": "LA",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:schonfeld:software-engineer-intern",
		"company": "Schonfeld",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/schonfeld/jobs/8498389",
		"location": "Greenwich, CT",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:schonfeld:quantitative-research-intern",
		"company": "Schonfeld",
		"role": "Quantitative Research Intern",
		"url": "https://job-boards.greenhouse.io/schonfeld/jobs/8498386",
		"location": "Greenwich, CT",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:imc-trading:research-analyst-intern",
		"company": "IMC Trading",
		"role": "Research Analyst Intern",
		"url": "https://job-boards.eu.greenhouse.io/imc/jobs/4823946101",
		"location": "Chicago, IL",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:merqube:financial-engineering-intern",
		"company": "MerQube",
		"role": "Financial Engineering Intern",
		"url": "https://job-boards.greenhouse.io/merqube/jobs/4734604006",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:engelhart:quantitative-research-intern",
		"company": "Engelhart",
		"role": "Quantitative Research Intern",
		"url": "https://job-boards.greenhouse.io/engelhart/jobs/8267059",
		"location": "Houston, TX",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:teza-technologies:quantitative-research-intern",
		"company": "Teza Technologies",
		"role": "Quantitative Research Intern",
		"url": "https://jobs.ashbyhq.com/teza-technologies/97aa06da-19b6-4baf-b8e4-4cd3b7f229b8/application?embed=true",
		"location": "Austin, TX",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:addepar:software-engineer-intern",
		"company": "Addepar",
		"role": "Software Engineer Intern",
		"url": "https://job-boards.greenhouse.io/addepar1/jobs/8927531002",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:addepar:data-engineer-intern",
		"company": "Addepar",
		"role": "Data Engineer Intern",
		"url": "https://job-boards.greenhouse.io/addepar1/jobs/8910327002",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:octaura:data-engineer-intern",
		"company": "Octaura",
		"role": "Data Engineer Intern",
		"url": "https://job-boards.greenhouse.io/octaura/jobs/4662934007",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:icapital:post-investments-technology-intern",
		"company": "iCapital",
		"role": "Post-Investments Technology Intern",
		"url": "https://job-boards.greenhouse.io/icapitalnetwork/jobs/8958702002",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:winklevoss-capital:software-engineer-intern",
		"company": "Winklevoss Capital",
		"role": "Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/winklevosscapital/993a02c3-0169-40e9-90d9-89ab73a4ec28/application?embed=true",
		"location": "NYC",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:stand-insurance:applied-science-software-engineer-intern",
		"company": "Stand Insurance",
		"role": "Applied Science Software Engineer Intern",
		"url": "https://jobs.ashbyhq.com/standinsurance/3b895f53-9bb3-4b0f-a6da-6745a7736f58/application?embed=true",
		"location": "SF",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	},
	{
		"source_key": "plan:iconiq-capital:engineering-intern",
		"company": "ICONIQ Capital",
		"role": "Engineering Intern",
		"url": "https://job-boards.greenhouse.io/iconiqhandshake/jobs/8394060",
		"location": "SF",
		"category": "Quant and fintech",
		"cpt_note": "Not checked"
	}
];
