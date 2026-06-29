import fs from "fs";
import path from "path";

const DB_FILE = path.join(process.cwd(), "db.json");

export interface Job {
  id: string;
  title: string;
  normalizedTitle: string;
  company: string;
  location: string;
  salary: string;
  experience: string;
  skills: string[];
  employmentType: string;
  workMode: "Remote" | "Hybrid" | "On-site";
  applyUrl: string;
  description: string;
  qualityScore: number;
  qualityMetrics: {
    hasSalary: boolean;
    hasSkills: boolean;
    hasExperience: boolean;
    hasDescription: boolean;
    isSpam: boolean;
  };
  status: "active" | "expired" | "spam" | "review";
  embedding: number[];
  createdAt: string;
  crawledFrom: string;
}

export interface CrawlerSource {
  id: string;
  companyName: string;
  targetUrl: string;
  selectors: {
    jobCard: string;
    title: string;
    link: string;
  };
  lastCrawledAt: string | null;
  status: "Idle" | "Running" | "Success" | "Failed";
  jobsDiscovered: number;
}

export interface Candidate {
  id: string;
  name: string;
  email: string;
  resumeFileName: string;
  resumeText: string;
  targetRole: string;
  targetLocation: string;
  skills: string[];
  embedding: number[];
  createdAt: string;
}

export interface MatchRecord {
  id: string;
  candidateId: string;
  jobId: string;
  score: number;
  strengths: string[];
  gaps: string[];
  recommendation: string;
  matchedAt: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  level: "info" | "warning" | "error";
  category: "CRAWLER" | "PIPELINE" | "MATCHER" | "SYSTEM";
  message: string;
}

export interface QueueItem {
  id: string;
  type: "crawler" | "enrichment" | "matching";
  crawlerId?: string;
  jobId?: string;
  candidateId?: string;
  status: "pending" | "processing" | "completed" | "failed";
  error?: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface SchedulerConfig {
  frequency: "hourly" | "daily" | "manual";
  status: "active" | "paused";
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export interface DatabaseSchema {
  jobs: Job[];
  crawlers: CrawlerSource[];
  candidates: Candidate[];
  matches: MatchRecord[];
  logs: AuditLog[];
  queue: QueueItem[];
  scheduler: SchedulerConfig;
}

const initialCrawlers: CrawlerSource[] = [
  {
    id: "cr_stripe",
    companyName: "Stripe",
    targetUrl: "https://stripe.com/jobs",
    selectors: {
      jobCard: "div.job-row",
      title: "h3.job-title",
      link: "a.job-link"
    },
    lastCrawledAt: "2026-06-28T14:30:00Z",
    status: "Idle",
    jobsDiscovered: 12
  },
  {
    id: "cr_vercel",
    companyName: "Vercel",
    targetUrl: "https://vercel.com/careers",
    selectors: {
      jobCard: ".careers-list-item",
      title: "h4",
      link: "a"
    },
    lastCrawledAt: "2026-06-28T18:15:00Z",
    status: "Idle",
    jobsDiscovered: 8
  },
  {
    id: "cr_linear",
    companyName: "Linear",
    targetUrl: "https://linear.app/careers",
    selectors: {
      jobCard: "[data-job-id]",
      title: ".title",
      link: "a"
    },
    lastCrawledAt: "2026-06-28T22:00:00Z",
    status: "Idle",
    jobsDiscovered: 4
  },
  {
    id: "cr_openai",
    companyName: "OpenAI",
    targetUrl: "https://openai.com/careers",
    selectors: {
      jobCard: "ul li.career-opportunity",
      title: "span.title",
      link: "a"
    },
    lastCrawledAt: null,
    status: "Idle",
    jobsDiscovered: 0
  }
];

const initialJobs: Job[] = [
  {
    id: "job_stripe_1",
    title: "Senior Full Stack Engineer (Fintech API Team)",
    normalizedTitle: "Full Stack Engineer",
    company: "Stripe",
    location: "San Francisco, CA",
    salary: "$180,000 - $225,000",
    experience: "5+ years",
    skills: ["REACT", "TYPESCRIPT", "RUBY ON RAILS", "POSTGRES", "REST APIS"],
    employmentType: "Full-time",
    workMode: "Hybrid",
    applyUrl: "https://stripe.com/jobs/senior-fullstack-fintech",
    description: "Stripe builds economic infrastructure for the internet. As a Senior Full-stack Engineer on our API core group, you will design the user interface and high-throughput background queues that route transactions and configure subscription rules. You will coordinate with product risk engines and verify compliance rules globally.",
    qualityScore: 95,
    qualityMetrics: {
      hasSalary: true,
      hasSkills: true,
      hasExperience: true,
      hasDescription: true,
      isSpam: false
    },
    status: "active",
    embedding: [],
    createdAt: "2026-06-27T08:00:00Z",
    crawledFrom: "https://stripe.com/jobs"
  },
  {
    id: "job_vercel_2",
    title: "Lead AI Solutions Architect",
    normalizedTitle: "AI Architect",
    company: "Vercel",
    location: "Remote (USA/Canada)",
    salary: "$195,000 - $240,000",
    experience: "7+ years",
    skills: ["NEXT.JS", "REACT", "TYPESCRIPT", "GEMINI API", "LLMS", "VECTOR DATABASES"],
    employmentType: "Full-time",
    workMode: "Remote",
    applyUrl: "https://vercel.com/careers/lead-ai-solutions-architect",
    description: "Vercel is looking for a Lead AI Solutions Architect to assist enterprise clients in building next-generation AI experiences using next.js. You will optimize rendering topologies (RSC), design LLM streaming middleware, configure semantic caching strategies, and integrate vector matching systems seamlessly into serverless functions.",
    qualityScore: 98,
    qualityMetrics: {
      hasSalary: true,
      hasSkills: true,
      hasExperience: true,
      hasDescription: true,
      isSpam: false
    },
    status: "active",
    embedding: [],
    createdAt: "2026-06-28T10:30:00Z",
    crawledFrom: "https://vercel.com/careers"
  },
  {
    id: "job_linear_3",
    title: "Senior Product Engineer - Workflow Automation",
    normalizedTitle: "Software Engineer",
    company: "Linear",
    location: "New York, NY",
    salary: "$160,000 - $200,000",
    experience: "4+ years",
    skills: ["REACT", "TYPESCRIPT", "GRAPHQL", "NODE.JS", "SQLITE"],
    employmentType: "Full-time",
    workMode: "On-site",
    applyUrl: "https://linear.app/careers/senior-product-engineer",
    description: "Linear's mission is to design tools people love. We are searching for an exceptional product-minded engineer to own our issue workflows, notification synchronization engines, and third-party SaaS integrations. You should have a pristine visual taste, obsess over milliseconds, and have experience building offline-first systems.",
    qualityScore: 90,
    qualityMetrics: {
      hasSalary: true,
      hasSkills: true,
      hasExperience: true,
      hasDescription: true,
      isSpam: false
    },
    status: "active",
    embedding: [],
    createdAt: "2026-06-28T11:45:00Z",
    crawledFrom: "https://linear.app/careers"
  }
];

const initialCandidates: Candidate[] = [
  {
    id: "cand_1",
    name: "Alex Rivera",
    email: "alex.rivera@vertexhire.in",
    resumeFileName: "alex_rivera_resume.pdf",
    resumeText: "SUMMARY\nExperienced Full Stack Engineer and Solutions Architect with 6 years of industry experience building fast, modular web platforms with React, TypeScript, Next.js, and Node.js. Expert in deploying scalable vector search architectures, fine-tuning APIs, and configuring high-performance Postgres schemas.\n\nSKILLS\nReact, Next.js, TypeScript, Node.js, Express, Python, PyTorch, Gemini API, PostgreSQL, Docker, AWS, GraphQL, Vector Embeddings, Tailwind CSS.\n\nEXPERIENCE\n- Senior Software Engineer at FinTech Corp (2023 - Present)\nBuilt core billing checkout pipelines routing $50M+ annual recurring payment lines. Created subscription microservices using Express and Postgres.\n- Full Stack Web Engineer at TechHQ (2020 - 2023)\nDesigned complex React layout systems and optimized real-time websocket collaborations with 99.9% uptime rates.",
    targetRole: "Full Stack Engineer",
    targetLocation: "Remote or New York",
    skills: ["REACT", "NEXT.JS", "TYPESCRIPT", "NODE.JS", "POSTGRESQL", "GEMINI API", "PYTHON"],
    embedding: [],
    createdAt: "2026-06-28T15:20:00Z"
  }
];

const initialMatches: MatchRecord[] = [
  {
    id: "match_1",
    candidateId: "cand_1",
    jobId: "job_vercel_2",
    score: 88,
    strengths: ["Highly proficient in React, Next.js, and TypeScript", "Direct experience with Gemini API and LLM configurations", "Strong architecture design and client deployment competencies"],
    gaps: ["Vercel Serverless optimization patterns not fully cited in previous experience", "Next.js RSC tuning specifics"],
    recommendation: "Excellent recommendation. Alex possesses exactly the core AI integrations, modern frontend stack, and backend pipeline experience required for the Solutions Architect role.",
    matchedAt: "2026-06-28T23:00:00Z"
  }
];

const initialLogs: AuditLog[] = [
  {
    id: "log_1",
    timestamp: "2026-06-28T23:00:00Z",
    level: "info",
    category: "SYSTEM",
    message: "VertexHire Job Intelligence Engine initialized successfully."
  }
];

export class Database {
  private schema: DatabaseSchema;

  constructor() {
    this.schema = {
      jobs: [],
      crawlers: [],
      candidates: [],
      matches: [],
      logs: [],
      queue: [],
      scheduler: {
        frequency: "hourly",
        status: "active",
        lastRunAt: null,
        nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
      }
    };
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        this.schema = JSON.parse(raw);
        console.log("Database file loaded successfully with", this.schema.jobs.length, "jobs.");
      } else {
        this.schema = {
          jobs: initialJobs,
          crawlers: initialCrawlers,
          candidates: initialCandidates,
          matches: initialMatches,
          logs: initialLogs,
          queue: [],
          scheduler: {
            frequency: "hourly",
            status: "active",
            lastRunAt: null,
            nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
          }
        };
        this.save();
        console.log("Database initialized with seed data.");
      }
      
      // Ensure properties exist on loaded schema
      if (!this.schema.queue) {
        this.schema.queue = [];
      }
      if (!this.schema.scheduler) {
        this.schema.scheduler = {
          frequency: "hourly",
          status: "active",
          lastRunAt: null,
          nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
        };
      }
    } catch (err) {
      console.error("Database failed to load. Resetting schema:", err);
      this.schema = {
        jobs: initialJobs,
        crawlers: initialCrawlers,
        candidates: initialCandidates,
        matches: initialMatches,
        logs: initialLogs,
        queue: [],
        scheduler: {
          frequency: "hourly",
          status: "active",
          lastRunAt: null,
          nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
        }
      };
    }
  }

  private save() {
    try {
      // Ensure directory exists
      const dir = path.dirname(DB_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.schema, null, 2), "utf-8");
    } catch (err) {
      console.error("Database save failed:", err);
    }
  }

  // --- Logs ---
  public addLog(level: "info" | "warning" | "error", category: "CRAWLER" | "PIPELINE" | "MATCHER" | "SYSTEM", message: string) {
    const log: AuditLog = {
      id: "log_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      timestamp: new Date().toISOString(),
      level,
      category,
      message
    };
    this.schema.logs.unshift(log);
    // Maintain a clean log cap of 100 entries
    if (this.schema.logs.length > 100) {
      this.schema.logs = this.schema.logs.slice(0, 100);
    }
    this.save();
    return log;
  }

  public getLogs(): AuditLog[] {
    return this.schema.logs;
  }

  // --- Jobs ---
  public getJobs(): Job[] {
    return this.schema.jobs;
  }

  public getJobById(id: string): Job | undefined {
    return this.schema.jobs.find(j => j.id === id);
  }

  public createJob(job: Omit<Job, "id" | "createdAt">): Job {
    const newJob: Job = {
      ...job,
      id: "job_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      createdAt: new Date().toISOString()
    };
    this.schema.jobs.unshift(newJob);
    this.save();
    this.addLog("info", "PIPELINE", `Ingested & saved new job: ${newJob.title} at ${newJob.company}`);
    return newJob;
  }

  public updateJob(id: string, updates: Partial<Job>): Job | null {
    const index = this.schema.jobs.findIndex(j => j.id === id);
    if (index === -1) return null;
    this.schema.jobs[index] = { ...this.schema.jobs[index], ...updates };
    this.save();
    return this.schema.jobs[index];
  }

  public deleteJob(id: string): boolean {
    const initialLen = this.schema.jobs.length;
    this.schema.jobs = this.schema.jobs.filter(j => j.id !== id);
    if (this.schema.jobs.length < initialLen) {
      this.save();
      this.addLog("info", "SYSTEM", `Deleted job index: ${id}`);
      return true;
    }
    return false;
  }

  // --- Crawlers ---
  public getCrawlers(): CrawlerSource[] {
    return this.schema.crawlers;
  }

  public getCrawlerById(id: string): CrawlerSource | undefined {
    return this.schema.crawlers.find(c => c.id === id);
  }

  public createCrawler(crawler: Omit<CrawlerSource, "id" | "lastCrawledAt" | "status" | "jobsDiscovered">): CrawlerSource {
    const newCrawler: CrawlerSource = {
      ...crawler,
      id: "cr_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      lastCrawledAt: null,
      status: "Idle",
      jobsDiscovered: 0
    };
    this.schema.crawlers.push(newCrawler);
    this.save();
    this.addLog("info", "CRAWLER", `Configured career crawler source: ${newCrawler.companyName}`);
    return newCrawler;
  }

  public updateCrawler(id: string, updates: Partial<CrawlerSource>): CrawlerSource | null {
    const index = this.schema.crawlers.findIndex(c => c.id === id);
    if (index === -1) return null;
    this.schema.crawlers[index] = { ...this.schema.crawlers[index], ...updates };
    this.save();
    return this.schema.crawlers[index];
  }

  public deleteCrawler(id: string): boolean {
    const initialLen = this.schema.crawlers.length;
    this.schema.crawlers = this.schema.crawlers.filter(c => c.id !== id);
    if (this.schema.crawlers.length < initialLen) {
      this.save();
      this.addLog("info", "SYSTEM", `Deleted crawler configuration: ${id}`);
      return true;
    }
    return false;
  }

  // --- Candidates ---
  public getCandidates(): Candidate[] {
    return this.schema.candidates;
  }

  public getCandidateById(id: string): Candidate | undefined {
    return this.schema.candidates.find(c => c.id === id);
  }

  public createCandidate(candidate: Omit<Candidate, "id" | "createdAt">): Candidate {
    const newCand: Candidate = {
      ...candidate,
      id: "cand_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      createdAt: new Date().toISOString()
    };
    this.schema.candidates.unshift(newCand);
    this.save();
    this.addLog("info", "SYSTEM", `Profile created for candidate: ${newCand.name}`);
    return newCand;
  }

  public updateCandidate(id: string, updates: Partial<Candidate>): Candidate | null {
    const index = this.schema.candidates.findIndex(c => c.id === id);
    if (index === -1) return null;
    this.schema.candidates[index] = { ...this.schema.candidates[index], ...updates };
    this.save();
    return this.schema.candidates[index];
  }

  // --- Matches ---
  public getMatches(): MatchRecord[] {
    return this.schema.matches;
  }

  public createMatch(match: Omit<MatchRecord, "id" | "matchedAt">): MatchRecord {
    const newMatch: MatchRecord = {
      ...match,
      id: "match_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      matchedAt: new Date().toISOString()
    };
    
    // Remove old match for this candidate and job to prevent cluttering
    this.schema.matches = this.schema.matches.filter(
      m => !(m.candidateId === match.candidateId && m.jobId === match.jobId)
    );

    this.schema.matches.unshift(newMatch);
    this.save();
    this.addLog("info", "MATCHER", `Generated job intelligence match for cand ID: ${match.candidateId} (Score: ${match.score}%)`);
    return newMatch;
  }

  // --- Queue ---
  public getQueue(): QueueItem[] {
    return this.schema.queue || [];
  }

  public addToQueue(item: Omit<QueueItem, "id" | "status" | "attempts" | "createdAt" | "updatedAt">): QueueItem {
    const newItem: QueueItem = {
      ...item,
      id: "q_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      status: "pending",
      attempts: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (!this.schema.queue) this.schema.queue = [];
    this.schema.queue.push(newItem);
    this.save();
    return newItem;
  }

  public updateQueueItem(id: string, updates: Partial<QueueItem>): QueueItem | null {
    if (!this.schema.queue) return null;
    const index = this.schema.queue.findIndex(item => item.id === id);
    if (index === -1) return null;
    this.schema.queue[index] = {
      ...this.schema.queue[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.schema.queue[index];
  }

  public clearQueue() {
    this.schema.queue = [];
    this.save();
  }

  // --- Scheduler ---
  public getScheduler(): SchedulerConfig {
    if (!this.schema.scheduler) {
      this.schema.scheduler = {
        frequency: "hourly",
        status: "active",
        lastRunAt: null,
        nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
      };
    }
    return this.schema.scheduler;
  }

  public updateScheduler(updates: Partial<SchedulerConfig>): SchedulerConfig {
    this.schema.scheduler = {
      ...this.getScheduler(),
      ...updates
    };
    this.save();
    return this.schema.scheduler;
  }

  public expireOldJobs(days: number = 30): number {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    let expiredCount = 0;

    this.schema.jobs = this.schema.jobs.map(job => {
      if (job.status === "active" && new Date(job.createdAt) < cutoffDate) {
        expiredCount++;
        return { ...job, status: "expired" };
      }
      return job;
    });

    if (expiredCount > 0) {
      this.save();
      this.addLog("info", "SYSTEM", `Expired ${expiredCount} stale job listings older than ${days} days.`);
    }
    return expiredCount;
  }

  public clearAllData() {
    this.schema = {
      jobs: initialJobs,
      crawlers: initialCrawlers,
      candidates: initialCandidates,
      matches: initialMatches,
      logs: initialLogs,
      queue: [],
      scheduler: {
        frequency: "hourly",
        status: "active",
        lastRunAt: null,
        nextRunAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
      }
    };
    this.save();
    this.addLog("info", "SYSTEM", "Database schema cleared and reset to factory seeding defaults.");
  }
}

export const dbInstance = new Database();
