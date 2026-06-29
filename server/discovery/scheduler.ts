import { dbInstance, SchedulerConfig } from "../db";

class AutonomousScheduler {
  private config: SchedulerConfig = {
    frequency: "hourly",
    status: "active",
    lastRunAt: null,
    nextRunAt: null
  };

  constructor() {
    this.loadConfig();
    this.calculateNextRun();
  }

  private loadConfig() {
    const saved = dbInstance.getScheduler();
    if (saved) {
      this.config = saved;
    } else {
      this.persist();
    }
  }

  private persist() {
    dbInstance.updateScheduler(this.config);
  }

  private calculateNextRun() {
    if (this.config.status === "paused") {
      this.config.nextRunAt = null;
      return;
    }

    const now = new Date();
    if (this.config.frequency === "hourly") {
      now.setHours(now.getHours() + 1);
    } else if (this.config.frequency === "daily") {
      now.setDate(now.getDate() + 1);
    } else {
      this.config.nextRunAt = null;
      return;
    }
    this.config.nextRunAt = now.toISOString();
  }

  public getConfig(): SchedulerConfig {
    this.loadConfig();
    return this.config;
  }

  public updateConfig(freq: "hourly" | "daily" | "manual", stat: "active" | "paused"): SchedulerConfig {
    this.config.frequency = freq;
    this.config.status = stat;
    this.calculateNextRun();
    this.persist();
    
    dbInstance.addLog("info", "SYSTEM", `Updated autonomous discovery schedule: ${freq.toUpperCase()} (${stat.toUpperCase()})`);
    return this.config;
  }

  public triggerManualRun() {
    this.config.lastRunAt = new Date().toISOString();
    this.calculateNextRun();
    this.persist();
    const expiredCount = dbInstance.expireOldJobs(30);
    dbInstance.addLog("info", "SYSTEM", `Triggered autonomous discovery run checkpoint. Cleaned up ${expiredCount} expired roles.`);
  }
}

export const autonomousScheduler = new AutonomousScheduler();
