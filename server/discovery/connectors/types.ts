import { Job } from "../../db";

export interface ConnectorStats {
  jobsDiscovered: number;
  lastRunAt: string | null;
  status: "Idle" | "Running" | "Success" | "Failed";
  errorCount: number;
}

export interface ConnectorHealth {
  status: "healthy" | "unhealthy" | "degraded";
  latency: number;
  error: string | null;
}

export interface Connector {
  id: string;
  name: string;
  type: string;
  discover(url: string, companyName: string): Promise<any[]>;
  crawl(rawJob: any): Promise<string>;
  normalize(rawJob: any, rawText: string): Promise<Partial<Job>>;
  health(): Promise<ConnectorHealth>;
  lastRun(): string | null;
  statistics(): ConnectorStats;
}
