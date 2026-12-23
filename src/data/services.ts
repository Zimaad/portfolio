export interface Service {
  slug: string;
  /** Short name used in links and breadcrumbs. */
  name: string;
  heading: string;
  lead: string;
  metaTitle: string;
  metaDescription: string;
  /** Lowest price in USD. Keep in step with the pricing answer in the home page FAQ. */
  priceFrom: number;
  timeline: string;
  deliverables: string[];
  sections: { title: string; body: string }[];
  projects: string[];
  faqs: { question: string; answer: string }[];
}

export const services: Service[] = [
  {
    slug: 'website-design',
    name: 'Website design',
    heading: 'Freelance website designer in Mumbai',
    lead: 'I design and build websites for startups and small businesses: the look, the words on the page, the code, and the launch.',
    metaTitle: 'Freelance Website Designer in Mumbai | Zimaad Azhari',
    metaDescription: 'Freelance website designer in Mumbai, working with clients worldwide. Custom, mobile-first websites and landing pages from $200, usually live in 3-5 days.',
    priceFrom: 200,
    timeline: '3-5 days for a landing page',
    deliverables: [
      'Custom design, not a resold template',
      'Layouts that work on phones, tablets, and desktops',
      'Page titles, descriptions, sitemap, and structured data',
      'Image and loading-speed tuning',
      'Analytics, so you can see where visitors come from',
      'Domain setup, launch, and post-launch support',
    ],
    sections: [
      {
        title: 'One person designs it and builds it',
        body: 'When a designer hands files to a separate developer, details get lost on the way. I do both, so the site you approve is the site that ships. It also means one conversation, one quote, and one person to call when something needs to change.',
      },
      {
        title: 'What kind of website do you need?',
        body: 'A landing page suits a single product, launch, or ad campaign: one page with one clear action. A business website covers your services, your work, and how to reach you across several pages. If customers need to log in, book, or pay, you are looking at a web application, and I build those too.',
      },
      {
        title: 'Built so search engines can read it',
        body: 'Good design does not help if nobody finds the page. Every site gets clean headings, real text in the HTML, sensible URLs, and fast loading. No honest designer can promise you the top spot on Google, but I can make sure nothing technical is holding you back.',
      },
    ],
    projects: ['codelens', 'hiatus'],
    faqs: [
      { question: 'How much does a website cost?', answer: 'A landing page starts around $200. Larger sites depend on the number of pages and features, so you get a quote after our first conversation.' },
      { question: 'Do you only work with businesses in Mumbai?', answer: 'No. I am based in Mumbai and work with clients around the world over email, Slack, and scheduled video calls.' },
      { question: 'Can you redesign my existing website?', answer: 'Yes. I start by looking at which pages already bring in visitors, then keep those addresses working or redirect them so the redesign does not cost you traffic.' },
    ],
  },
  {
    slug: 'software-development',
    name: 'Software development',
    heading: 'Freelance software developer for custom web apps',
    lead: 'Dashboards, marketplaces, internal tools, and SaaS platforms, built end to end with React, Next.js, Node.js, and Python.',
    metaTitle: 'Freelance Software Developer, Custom Web Apps | Zimaad Azhari',
    metaDescription: 'Hire a freelance full-stack software developer for dashboards, SaaS platforms and internal tools. React, Next.js, Node.js and Python. Web apps from $800 in 2-4 weeks.',
    priceFrom: 800,
    timeline: '2-4 weeks for most web apps',
    deliverables: [
      'Frontend, backend, and database in one build',
      'User accounts, roles, and permissions',
      'Payments and third-party API integrations',
      'Admin dashboards and reporting',
      'Cloud deployment',
      'Bug fixes and adjustments after launch',
    ],
    sections: [
      {
        title: 'When custom software makes sense',
        body: 'If an existing product does the job, use it. Custom software earns its cost when your team is copying data between spreadsheets, when no tool matches the way you work, or when the software is the thing you sell. If I think you are better off buying than building, I will say so on the first call.',
      },
      {
        title: 'Technology chosen for the job',
        body: 'Most projects use React or Next.js on the front, Node.js or Python behind it, and Firebase or MongoDB for data. These are widely used, so another developer can pick up the code later. You are never locked in to me.',
      },
      {
        title: 'You see it while it is being built',
        body: 'We agree on scope and price before any code is written. After that you get regular updates and working versions to try, so changes happen early, while they are still cheap.',
      },
    ],
    projects: ['echonote', 'codelens'],
    faqs: [
      { question: 'How much does a custom web application cost?', answer: 'Full web applications start from $800. The final price depends on features, integrations, and how much design is involved, and you get it before work begins.' },
      { question: 'Can you work on an existing codebase?', answer: 'Yes. I can add features, fix problems, or connect new services to what you already have. I read through the code first and tell you what I find before quoting.' },
      { question: 'What happens after launch?', answer: 'Every project includes a post-launch support period for fixes and adjustments. If you want ongoing maintenance, I offer flexible retainers.' },
    ],
  },
  {
    slug: 'ai-development',
    name: 'AI development',
    heading: 'AI developer for agents, chatbots, and automation',
    lead: 'I build AI tools that do a specific job well, and connect them to the software your business already runs on.',
    metaTitle: 'Freelance AI Developer: Agents & Chatbots | Zimaad Azhari',
    metaDescription: 'Freelance AI developer building custom agents, chatbots and workflow automation with LangGraph, OpenAI and Gemini. AI-powered tools from $1,300 in 3-6 weeks.',
    priceFrom: 1300,
    timeline: '3-6 weeks for most AI tools',
    deliverables: [
      'Chatbots that answer from your own content',
      'AI agents that carry out multi-step tasks',
      'Document, audio, and data analysis tools',
      'Workflow automation between the apps you use',
      'OpenAI, Gemini, and open-model integrations',
      'AI features added to an existing product',
    ],
    sections: [
      {
        title: 'Start with the task, not the model',
        body: 'The best AI projects begin with a chore somebody already does by hand: sorting emails, reading long documents, writing up meetings. We pick one, work out what a good result looks like, and build towards that.',
      },
      {
        title: 'AI products I have already built',
        body: 'Hiatus uses LangGraph agents to search academic papers and surface research gaps. Echonote turns meeting recordings into transcripts that show who said what. CodeLens maps a codebase and explains each module. You can open all three case studies below.',
      },
      {
        title: 'Automation without the AI, when that is enough',
        body: 'Plenty of repetitive work only needs two systems to talk to each other. A plain integration is cheaper to run and easier to trust than a language model, so that is what I will suggest when it solves the problem.',
      },
    ],
    projects: ['hiatus', 'echonote', 'codelens'],
    faqs: [
      { question: 'Can you add AI to my existing product?', answer: 'Yes. Chatbots, agents, recommendations, and OpenAI or Gemini features can usually be added to your current stack without rebuilding it.' },
      { question: 'How much does an AI tool cost to build?', answer: 'AI-powered tools start from $1,300 depending on complexity. AI providers also charge for usage, and I estimate that running cost with you before we start.' },
      { question: 'Which AI models do you work with?', answer: 'OpenAI, Gemini, and open models such as Llama, usually through LangChain or LangGraph. The choice depends on quality, cost, and how private your data needs to be.' },
    ],
  },
  {
    slug: 'startup-mvp-development',
    name: 'MVPs for startup founders',
    heading: 'MVP developer for startup founders',
    lead: 'You have an idea and need something real in front of users. I am a startup co-founder myself, and I build first versions for other founders.',
    metaTitle: 'MVP Developer for Startup Founders | Zimaad Azhari',
    metaDescription: 'Startup founder with an idea to test? I design and build MVPs from $800, usually in 2-4 weeks. Work directly with a developer who co-founded a software studio.',
    priceFrom: 800,
    timeline: '2-4 weeks for most first versions',
    deliverables: [
      'Help turning a rough idea into a clear scope',
      'Wireframes and design before the build',
      'A working product people can sign up for and use',
      'Analytics, to learn from early users',
      'Launch and cloud deployment',
      'Support after launch as you learn and adjust',
    ],
    sections: [
      {
        title: 'Build less, learn sooner',
        body: 'A first version has one purpose: finding out whether people want this. We list everything you imagine the product doing, then cut it down to the one path that proves the idea. The rest waits until real users ask for it.',
      },
      {
        title: 'From one founder to another',
        body: 'I co-founded Zimx Solutions LLP, a software studio in Mumbai, so I know the trade-offs between speed, budget, and polish from your side of the table. When a project outgrows one developer, the studio can take on more of it.',
      },
      {
        title: 'No technical co-founder needed',
        body: 'You bring the customer and the problem. I handle design, engineering, and deployment, and explain the decisions in plain language so you can make them with confidence and answer for them later.',
      },
    ],
    projects: ['hiatus', 'echonote'],
    faqs: [
      { question: 'What does an MVP cost?', answer: 'Most start from $800 as a web application, or $1,300 when AI is at the core. If a landing page is enough to test demand, that starts around $200, and I will tell you if it is.' },
      { question: 'I only have a rough idea. Is that enough?', answer: 'Yes. The discovery phase is for exactly that: refining the concept, setting the scope, and finding the smartest way to build it. You do not need a detailed spec.' },
      { question: 'Can you keep working on the product after launch?', answer: 'Yes. Every project includes post-launch support, and after that I offer flexible retainers for new features and maintenance.' },
    ],
  },
];
