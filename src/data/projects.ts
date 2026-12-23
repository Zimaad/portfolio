export interface Project {
  title: string;
  /** What it is, in a few plain words. Used in page titles and links. */
  tagline: string;
  techStack: string;
  image: string;
  liveUrl?: string;
  githubUrl?: string;
  slug: string;
  description: string;
  details?: string;
  conclusion?: string;
  year?: string;
  role?: string;
  clientType?: string;
  results?: string;
}

export const projects: Project[] = [
  {
    title: 'Hiatus',
    tagline: 'AI Research Assistant',
    slug: 'hiatus',
    techStack: 'NEXT.JS 16 / LANGGRAPH / FASTAPI / LLAMA 3.3 / FIREBASE',
    image: '/projects/hiatus.webp',
    liveUrl: 'https://hiatus-three.vercel.app/',
    githubUrl: 'https://github.com/Zimaad/hiatus',
    description: 'An AI-powered research workspace that automates the heavy lifting of academic analysis, turning weeks of work into hours.',
    year: '2026',
    role: 'End-to-End Development',
    clientType: 'Internal Product',
    results: 'Reduced research time by 80% for academic teams',
    details: 'The problem was simple: finding genuine gaps in research papers was taking weeks. Hiatus solves this with autonomous AI agents (built on LangGraph) that navigate academic databases, break down complex papers, and surface novel insights in real-time. The full-stack build includes a FastAPI backend communicating with a Next.js 16 frontend, ensuring the AI\'s "thinking" process streams live without lag. It\'s the kind of tool that turns a painful chore into a quick collaboration with an AI partner.',
    conclusion: 'This project proved that agentic AI workflows can genuinely replace manual research processes. The architecture handles high-latency AI operations gracefully, and the real-time streaming UX makes complex analysis feel effortless.'
  },
  {
    title: 'Echonote',
    tagline: 'AI Meeting Transcription App',
    slug: 'echonote',
    techStack: 'NEXT.JS 15 / ELECTRON / WHISPER / PYANNOTE',
    image: '/projects/echonote.webp',
    liveUrl: 'https://echonote1.vercel.app/',
    githubUrl: 'https://github.com/Zimaad/Echonote1',
    description: 'A desktop app that converts messy meeting recordings into searchable, speaker-tagged transcripts, so teams never miss a detail.',
    year: '2025',
    role: 'End-to-End Development',
    clientType: 'Productivity Tool',
    results: 'Processes 1hr meetings in under 3 minutes with speaker identification',
    details: 'Built to solve the universal pain of missed details in meetings. Echonote integrates OpenAI Whisper for transcription and Pyannote for speaker diarization. The AI figures out who said what. As an Electron app, it runs natively on desktop and translates raw audio into structured, searchable data. You can search for specific moments in a conversation just like searching a PDF.',
    conclusion: 'The key challenge was balancing local performance with cloud inference. The diarization pipeline turned out exceptionally well. Reviewing hour-long transcripts becomes effortless when every statement is tagged to the right person.'
  },
  {
    title: 'CodeLens',
    tagline: 'AI Codebase Visualizer',
    slug: 'codelens',
    techStack: 'REACT 19 / VITE / D3.JS / LANGCHAIN / LLM APIS / TAILWIND V4',
    image: '/projects/codelens.webp',
    liveUrl: 'https://codelens-two.vercel.app/',
    githubUrl: 'https://github.com/Zimaad/codelens',
    description: 'A visual tool that maps massive codebases into interactive dependency graphs, with AI-powered explanations for every module.',
    year: '2026',
    role: 'End-to-End Development',
    clientType: 'Developer Tool',
    results: 'Visualizes 1000+ file codebases with AI-driven insights',
    details: 'Dropping into a massive, unfamiliar codebase is a nightmare for any development team. CodeLens generates a force-directed graph of every file relationship using D3.js, then layers on AI-powered insights via LangChain. Click any node and the AI explains how that module fits into the whole system. Built with React 19 and optimized to handle thousands of nodes without breaking a sweat.',
    conclusion: 'This project was as much about design as data visualization. Figuring out how to render thousands of interconnected nodes without overwhelming either the browser or the user was the core engineering challenge, and the result is a tool I still use on every new project.'
  },
];
