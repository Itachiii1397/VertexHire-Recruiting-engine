import { Connector, ConnectorStats, ConnectorHealth } from "./types";
import { Job } from "../../db";

export class CSVConnector implements Connector {
  id = "csv";
  name = "CSV Inbound Bulk Connector";
  type = "bulk";
  private stats: ConnectorStats = {
    jobsDiscovered: 0,
    lastRunAt: null,
    status: "Idle",
    errorCount: 0
  };

  async discover(url: string, companyName: string): Promise<any[]> {
    this.stats.status = "Running";
    this.stats.lastRunAt = new Date().toISOString();

    const mockJobs = [
      {
        id: "csv_701",
        title: "Principal Engineer - Core Database Services",
        company: companyName,
        location: "Dublin, Ireland",
        salary: "€160,000 - €210,000",
        skills: "SQL, Postgres, Rust, C++",
        url: `https://vertexhire.in/bulk-ingested/csv_701`,
        description: `CSV Import.
        Principal role focused on transactional reliability, partitioning schemes, and query planning optimization.
        Required skills: SQL, Postgres, Rust, C++`
      }
    ];

    this.stats.jobsDiscovered += mockJobs.length;
    this.stats.status = "Success";
    return mockJobs;
  }

  async crawl(rawJob: any): Promise<string> {
    return rawJob.description || "";
  }

  async normalize(rawJob: any, rawText: string): Promise<Partial<Job>> {
    return {
      title: rawJob.title,
      company: rawJob.company,
      location: rawJob.location || "Remote",
      salary: rawJob.salary || "Disclosed in interview",
      experience: "Principal (8+ years)",
      skills: (rawJob.skills || "").split(",").map((s: string) => s.trim()),
      employmentType: "Full-time",
      workMode: "On-site",
      description: rawText,
      applyUrl: rawJob.url
    };
  }

  async health(): Promise<ConnectorHealth> {
    return {
      status: "healthy",
      latency: 5,
      error: null
    };
  }

  lastRun(): string | null {
    return this.stats.lastRunAt;
  }

  statistics(): ConnectorStats {
    return this.stats;
  }
}
