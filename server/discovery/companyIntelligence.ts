import { dbInstance, Job } from "../db";

export interface CompanyIntelligence {
  id: string;
  name: string;
  industry: string;
  hiringTrend: "Surging" | "Steady" | "Slowing" | "Stable";
  careerUrl: string;
  atsPlatform: "Greenhouse" | "Lever" | "Ashby" | "Workday" | "SmartRecruiters" | "In-house";
  techStack: string[];
  remotePolicy: "100% Remote" | "Flexible Hybrid" | "Strict Office";
  departmentsHiring: string[];
  averageSalary: string;
  growthSignals: string[];
  lastCrawl: string;
  healthScore: number;
}

export class CompanyIntelligenceService {
  private static mockIntelligence: Record<string, CompanyIntelligence> = {
    "Stripe": {
      id: "comp_stripe",
      name: "Stripe",
      industry: "Fintech & Payments",
      hiringTrend: "Surging",
      careerUrl: "https://stripe.com/jobs",
      atsPlatform: "Greenhouse",
      techStack: ["React", "Ruby", "TypeScript", "Go", "Kubernetes"],
      remotePolicy: "Flexible Hybrid",
      departmentsHiring: ["Engineering", "Product Management", "Developer Relations"],
      averageSalary: "$165,000 - $220,000",
      growthSignals: ["Expanding Dublin Core Ledger infrastructure team", "Increasing Dublin Hub headcounts"],
      lastCrawl: new Date().toISOString(),
      healthScore: 98
    },
    "Vercel": {
      id: "comp_vercel",
      name: "Vercel",
      industry: "Web Hosting & Cloud Frontend",
      hiringTrend: "Steady",
      careerUrl: "https://vercel.com/careers",
      atsPlatform: "Lever",
      techStack: ["Next.js", "React", "Rust", "TypeScript", "AWS"],
      remotePolicy: "100% Remote",
      departmentsHiring: ["Frameworks & Frontend Core", "Edge Infrastructure"],
      averageSalary: "$180,000 - $250,000",
      growthSignals: ["Optimizing serverless layouts and middleware performance"],
      lastCrawl: new Date().toISOString(),
      healthScore: 95
    },
    "Linear": {
      id: "comp_linear",
      name: "Linear",
      industry: "Collaborative Software & Productivity Tools",
      hiringTrend: "Stable",
      careerUrl: "https://linear.app/careers",
      atsPlatform: "Ashby",
      techStack: ["React", "TypeScript", "Node", "Figma", "Postgres"],
      remotePolicy: "100% Remote",
      departmentsHiring: ["Product Engineering", "UI/UX Design"],
      averageSalary: "€90,000 - €120,000",
      growthSignals: ["Refining workspaces collaboration UI standard"],
      lastCrawl: new Date().toISOString(),
      healthScore: 96
    },
    "OpenAI": {
      id: "comp_openai",
      name: "OpenAI",
      industry: "Artificial Intelligence",
      hiringTrend: "Surging",
      careerUrl: "https://openai.com/careers",
      atsPlatform: "Greenhouse",
      techStack: ["Python", "PyTorch", "CUDA", "Kubernetes"],
      remotePolicy: "Strict Office",
      departmentsHiring: ["Research & Reasoning Engineers", "Fine-Tuning Teams"],
      averageSalary: "$350,000 - $450,000",
      growthSignals: ["Aggressively expanding reinforcement learning pipelines"],
      lastCrawl: new Date().toISOString(),
      healthScore: 99
    }
  };

  /**
   * Retrieves or builds company intelligence automatically.
   */
  public static getIntelligence(companyName: string): CompanyIntelligence {
    const existing = Object.keys(this.mockIntelligence).find(k => k.toLowerCase() === companyName.toLowerCase());
    if (existing) {
      return this.mockIntelligence[existing];
    }

    // Build custom intelligence dynamically on-demand for new company
    const dynamicIntel: CompanyIntelligence = {
      id: `comp_${companyName.toLowerCase().replace(/\s+/g, "_")}`,
      name: companyName,
      industry: "Information Technology",
      hiringTrend: "Steady",
      careerUrl: `https://${companyName.toLowerCase().replace(/\s+/g, "")}.com/careers`,
      atsPlatform: "In-house",
      techStack: ["React", "Node.js", "TypeScript", "PostgreSQL"],
      remotePolicy: "Flexible Hybrid",
      departmentsHiring: ["Engineering"],
      averageSalary: "Disclosed on Interview",
      growthSignals: [`Discovered new job postings on career site`],
      lastCrawl: new Date().toISOString(),
      healthScore: 85
    };

    this.mockIntelligence[companyName] = dynamicIntel;
    return dynamicIntel;
  }

  public static getAllIntelligence(): CompanyIntelligence[] {
    // Collect all unique companies currently present in jobs
    const activeJobs = dbInstance.getJobs();
    const activeCompanies = Array.from(new Set(activeJobs.map(j => j.company)));
    
    // Ensure all active companies are registered in intelligence dictionary
    activeCompanies.forEach(name => this.getIntelligence(name));

    return Object.values(this.mockIntelligence);
  }
}
