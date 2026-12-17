export const SERVICES = [
  { id: 'ai', title: 'AI & automation',
    short: 'Automate repetitive tasks and connect the tools your team already uses.',
    long: 'We build automations and AI features for specific jobs: sorting incoming requests, answering common customer questions, moving data between systems. We look at the task first and choose the tools after.',
    chips: ['AI automation', 'AI agents', 'LLM integration', 'Workflow design', 'Data pipelines'] },
  { id: 'security', title: 'Cybersecurity',
    short: 'Security reviews and penetration testing for websites, apps and networks.',
    long: 'We test your websites, apps and infrastructure the way an attacker would. You get a list of what we found, how serious each issue is and how to fix it. We only test systems you own or have permission to test.',
    chips: ['Penetration testing', 'Web & API security', 'Security reviews', 'Infrastructure assessment', 'Hardening'] },
  { id: 'web', title: 'Websites & software',
    short: 'Company websites, web apps and internal tools.',
    long: 'We design and build company websites, web applications, dashboards and internal tools, and connect them to the systems you already use.',
    chips: ['Web design', 'Frontend & backend', 'Web applications', 'Dashboards', 'Integrations'] },
  { id: 'data', title: 'Data & analytics',
    short: 'Dashboards and reports built on your own data.',
    long: 'Your data is probably spread across spreadsheets, apps and databases. We bring it together, clean it up and build reports your team can read without asking someone to run a query.',
    chips: ['Dashboards', 'Business intelligence', 'Data analysis', 'Reporting', 'Visualisation'] },
  { id: 'seo', title: 'SEO & growth',
    short: 'Technical SEO, content and tracking, so the right people find you.',
    long: 'We fix the technical problems that hold a site back in search, improve the pages that matter most, and set up tracking so you can see what is bringing in enquiries.',
    chips: ['Technical SEO', 'On-page SEO', 'Content strategy', 'Search analytics', 'Conversion optimisation'] },
  { id: 'network', title: 'Network & infrastructure',
    short: 'Networks, servers and cloud, set up properly and documented.',
    long: 'We plan and set up office networks, servers and cloud environments, add monitoring, and write down how everything is configured so it does not depend on one person remembering.',
    chips: ['Network design', 'Cloud infrastructure', 'Configuration', 'Monitoring', 'Documentation'] },
];

export const PROCESS = [
  { n: '01', t: 'Talk', d: 'You tell us what you need. We ask questions until we understand the problem and what a good result looks like.' },
  { n: '02', t: 'Scope', d: 'You get a written plan: what is included, how long it will take and what it costs.' },
  { n: '03', t: 'Build', d: 'We work in short stages and show you progress as we go, so changes are easy to make.' },
  { n: '04', t: 'Hand over', d: 'When it is live we document it, and we agree with you what support looks like afterwards.' },
];

export const FAQ = [
  ['What do you work on?', 'Websites and software, AI and automation, cybersecurity, networks and infrastructure, data and analytics, and SEO. Some clients hire us for one job. Others bring a bigger project that touches several of these.'],
  ['Do I need to know exactly what I need?', 'No. Most people don\'t when they first get in touch. Tell us what is going wrong or what you want to launch and we will work out the scope together.'],
  ['Can you work with what we already have?', 'Yes. We can fix, extend or connect an existing website or system. We would only suggest starting again if the old setup is really in the way.'],
  ['How do you price projects?', 'Based on the work involved: scope, complexity and timeline. You get a written quote before anything starts. We don\'t sell fixed packages.'],
  ['How does security testing work?', 'We only test systems you own or have written permission to test. We agree what is in scope and how we will test before we begin, and the report explains how to fix each issue.'],
  ['What happens after launch?', 'We hand over documentation, and we can stay on for maintenance, monitoring and updates. We agree that with you before the project ends.'],
];
