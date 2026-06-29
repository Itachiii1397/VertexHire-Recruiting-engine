import { dbInstance, QueueItem } from "../db";

class ResilientPriorityQueue {
  private rateLimitWindowMs = 60000;
  private maxRequestsPerWindow = 100;
  private requestsInWindow = 0;

  public enqueue(job: Omit<QueueItem, "id" | "status" | "attempts" | "createdAt" | "updatedAt">): QueueItem {
    const newItem = dbInstance.addToQueue(job);
    return newItem;
  }

  public getJobs(): QueueItem[] {
    return dbInstance.getQueue();
  }

  public clearQueue() {
    dbInstance.clearQueue();
  }

  public async processBatch(onProcessJob: (job: QueueItem) => Promise<void>): Promise<{ processed: number; failed: number; dlqCount: number }> {
    const activeJobs = dbInstance.getQueue();
    let processed = 0;
    let failed = 0;
    let dlqCount = 0;

    const pending = activeJobs.filter(j => j.status === "pending");

    for (const job of pending) {
      if (this.requestsInWindow >= this.maxRequestsPerWindow) {
        dbInstance.addLog("warning", "SYSTEM", `Rate limit hit. Postponing job execution.`);
        break;
      }

      dbInstance.updateQueueItem(job.id, { status: "processing" });
      this.requestsInWindow++;

      try {
        await onProcessJob(job);
        dbInstance.updateQueueItem(job.id, { status: "completed" });
        processed++;
      } catch (err: any) {
        const attempts = (job.attempts || 0) + 1;
        const maxAttempts = 3;
        
        if (attempts >= maxAttempts) {
          dbInstance.updateQueueItem(job.id, { status: "failed", error: err.message || String(err), attempts });
          dlqCount++;
          dbInstance.addLog("error", "SYSTEM", `Job ${job.id} failed after maximum attempts (${attempts}/${maxAttempts}).`);
        } else {
          dbInstance.updateQueueItem(job.id, { status: "pending", error: err.message || String(err), attempts });
          failed++;
          dbInstance.addLog("warning", "SYSTEM", `Job ${job.id} failed (attempt ${attempts}/${maxAttempts}). Will retry.`);
        }
      }
    }

    // Reset rate limit window counter after some time
    setTimeout(() => {
      this.requestsInWindow = 0;
    }, this.rateLimitWindowMs);

    return { processed, failed, dlqCount };
  }
}

export const resilientQueue = new ResilientPriorityQueue();
