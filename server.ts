import express, { Request, Response } from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { dbInstance } from "./server/db";
import { processCrawledJob } from "./server/pipeline";
import { executeCrawlerRun } from "./server/crawler";
import { analyzeMatchStrength, normalizeJobTitle } from "./server/gemini";

// Vertex Discovery Network Integrations
import { CompanyIntelligenceService } from "./server/discovery/companyIntelligence";
import { AnalyticsService } from "./server/discovery/analytics";
import { GreenhouseConnector } from "./server/discovery/connectors/greenhouse";
import { LeverConnector } from "./server/discovery/connectors/lever";
import { AshbyConnector } from "./server/discovery/connectors/ashby";
import { WorkdayConnector } from "./server/discovery/connectors/workday";
import { SmartRecruitersConnector } from "./server/discovery/connectors/smartrecruiters";
import { RemoteOKConnector } from "./server/discovery/connectors/remoteok";
import { CompanyConnector } from "./server/discovery/connectors/company";
import { CSVConnector } from "./server/discovery/connectors/csv";

const connectorsList = [
  new GreenhouseConnector(),
  new LeverConnector(),
  new AshbyConnector(),
  new WorkdayConnector(),
  new SmartRecruitersConnector(),
  new RemoteOKConnector(),
  new CompanyConnector(),
  new CSVConnector()
];

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Endpoints for VertexHire OS Job Intelligence Engine

  // 1. System Logs
  app.get("/api/logs", (req: Request, res: Response) => {
    res.json(dbInstance.getLogs());
  });

  // 1b. Company Intelligence Entity Registry
  app.get("/api/company-intelligence", (req: Request, res: Response) => {
    res.json(CompanyIntelligenceService.getAllIntelligence());
  });

  // 1c. Systems and Hiring Discovery Analytics
  app.get("/api/discovery-analytics", (req: Request, res: Response) => {
    res.json(AnalyticsService.getAnalytics());
  });

  // 1d. Connectors Health and Statistics Registry
  app.get("/api/connectors", async (req: Request, res: Response) => {
    const results = [];
    for (const conn of connectorsList) {
      const h = await conn.health();
      results.push({
        id: conn.id,
        name: conn.name,
        type: conn.type,
        health: h.status,
        latency: h.latency,
        error: h.error,
        statistics: conn.statistics()
      });
    }
    res.json(results);
  });

  // 2. Jobs Feed
  app.get("/api/jobs", (req: Request, res: Response) => {
    res.json(dbInstance.getJobs());
  });

  app.delete("/api/jobs/:id", (req: Request, res: Response) => {
    const { id } = req.params;
    const success = dbInstance.deleteJob(id);
    if (success) {
      res.json({ success: true, message: "Job listing rejected and removed." });
    } else {
      res.status(404).json({ error: "Job not found" });
    }
  });

  // 3. Crawlers Management
  app.get("/api/crawlers", (req: Request, res: Response) => {
    res.json(dbInstance.getCrawlers());
  });

  app.post("/api/crawlers", (req: Request, res: Response) => {
    const { companyName, targetUrl, selectors } = req.body;
    if (!companyName || !targetUrl) {
      res.status(400).json({ error: "Company name and target URL are required." });
      return;
    }
    const newCrawler = dbInstance.createCrawler({
      companyName,
      targetUrl,
      selectors: selectors || { jobCard: ".job", title: "h2", link: "a" }
    });
    res.status(201).json(newCrawler);
  });

  app.post("/api/crawlers/:id/run", async (req: Request, res: Response) => {
    const { id } = req.params;
    try {
      const runResult = await executeCrawlerRun(id);
      res.json(runResult);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Crawler failure" });
    }
  });

  // 4. Candidate Profiles
  app.get("/api/candidates", (req: Request, res: Response) => {
    res.json(dbInstance.getCandidates());
  });

  app.post("/api/candidates", (req: Request, res: Response) => {
    const { name, email, resumeText, targetRole, targetLocation, skills } = req.body;
    if (!name || !email || !resumeText) {
      res.status(400).json({ error: "Name, email, and resume content are required." });
      return;
    }
    const candidate = dbInstance.createCandidate({
      name,
      email,
      resumeFileName: "uploaded_resume.txt",
      resumeText,
      targetRole: targetRole || "Software Engineer",
      targetLocation: targetLocation || "Remote",
      skills: skills || [],
      embedding: []
    });
    res.status(201).json(candidate);
  });

  // 5. Normalization sandbox demo API
  app.post("/api/normalize-title", async (req: Request, res: Response) => {
    const { title } = req.body;
    if (!title) {
      res.status(400).json({ error: "Title parameter is required." });
      return;
    }
    try {
      const normalized = await normalizeJobTitle(title);
      res.json({ title, normalized });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 6. Manual Pipeline Parser / Career page link extractor
  app.post("/api/pipeline/ingest", async (req: Request, res: Response) => {
    const { rawText, url, companyName } = req.body;
    if (!rawText || !url || !companyName) {
      res.status(400).json({ error: "rawText, url, and companyName parameters are required." });
      return;
    }
    try {
      const result = await processCrawledJob(rawText, url, companyName);
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Pipeline processing error." });
    }
  });

  // 7. AI Resume Job Matching Engine
  app.post("/api/match", async (req: Request, res: Response) => {
    const { candidateId, jobId } = req.body;
    if (!candidateId || !jobId) {
      res.status(400).json({ error: "candidateId and jobId are required." });
      return;
    }

    const candidate = dbInstance.getCandidateById(candidateId);
    const job = dbInstance.getJobById(jobId);

    if (!candidate || !job) {
      res.status(404).json({ error: "Candidate or Job entry could not be found." });
      return;
    }

    try {
      dbInstance.addLog("info", "MATCHER", `Initiating semantic matcher between ${candidate.name} and "${job.title}" at ${job.company}`);
      const comparison = await analyzeMatchStrength(candidate.resumeText, job.description);
      
      const savedMatch = dbInstance.createMatch({
        candidateId: candidate.id,
        jobId: job.id,
        score: comparison.score,
        strengths: comparison.strengths,
        gaps: comparison.gaps,
        recommendation: comparison.recommendation
      });

      res.json(savedMatch);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Matching analysis crash." });
    }
  });

  // 8. Operations Queue Endpoints
  app.get("/api/queue", (req: Request, res: Response) => {
    res.json(dbInstance.getQueue());
  });

  app.post("/api/queue/clear", (req: Request, res: Response) => {
    dbInstance.clearQueue();
    res.json({ success: true, message: "Queue history wiped." });
  });

  app.post("/api/queue/process", async (req: Request, res: Response) => {
    await processPendingQueue();
    res.json({ success: true, message: "Manual queue batch execution complete.", queue: dbInstance.getQueue() });
  });

  // 9. Scheduler Configuration Endpoints
  app.get("/api/scheduler", (req: Request, res: Response) => {
    res.json(dbInstance.getScheduler());
  });

  app.post("/api/scheduler", (req: Request, res: Response) => {
    const updated = dbInstance.updateScheduler(req.body);
    res.json(updated);
  });

  // 10. Exception Approvals and Job Modifications
  app.post("/api/jobs/:id/approve", (req: Request, res: Response) => {
    const { id } = req.params;
    const updated = dbInstance.updateJob(id, { status: "active" });
    if (updated) {
      dbInstance.addLog("info", "PIPELINE", `Recruiter APPROVED exception job: "${updated.title}" at ${updated.company}`);
      res.json({ success: true, job: updated });
    } else {
      res.status(404).json({ error: "Job listing not found." });
    }
  });

  app.patch("/api/jobs/:id", (req: Request, res: Response) => {
    const { id } = req.params;
    const updated = dbInstance.updateJob(id, req.body);
    if (updated) {
      dbInstance.addLog("info", "PIPELINE", `Recruiter MODIFIED details for job: "${updated.title}"`);
      res.json(updated);
    } else {
      res.status(404).json({ error: "Job listing not found." });
    }
  });

  // Helper function to process queue tasks
  async function processPendingQueue() {
    const queue = dbInstance.getQueue();
    const pending = queue.filter(item => item.status === "pending");
    if (pending.length === 0) return;

    dbInstance.addLog("info", "SYSTEM", `Running queue engine: Processing ${pending.length} pending items.`);

    for (const item of pending) {
      dbInstance.updateQueueItem(item.id, { status: "processing" });
      try {
        if (item.type === "crawler" && item.crawlerId) {
          dbInstance.addLog("info", "CRAWLER", `Processing queue: Executing crawler run for ID ${item.crawlerId}`);
          const result = await executeCrawlerRun(item.crawlerId);
          if (result.success) {
            dbInstance.updateQueueItem(item.id, { status: "completed" });
          } else {
            dbInstance.updateQueueItem(item.id, { status: "failed", error: "Crawler simulation yielded zero listings." });
          }
        } else {
          dbInstance.updateQueueItem(item.id, { status: "completed" });
        }
      } catch (err: any) {
        dbInstance.updateQueueItem(item.id, { status: "failed", error: err.message || "Execution exception" });
      }
    }
  }

  // Background Automation Cron (Every 30 seconds)
  setInterval(async () => {
    const scheduler = dbInstance.getScheduler();
    if (scheduler.status === "paused") return;

    const now = new Date();
    const nextRun = new Date(scheduler.nextRunAt || "");

    if (now >= nextRun) {
      dbInstance.addLog("info", "SYSTEM", "Automated scheduled discovery cron wake-up.");
      
      const crawlers = dbInstance.getCrawlers();
      for (const crawler of crawlers) {
        dbInstance.addToQueue({
          type: "crawler",
          crawlerId: crawler.id
        });
      }

      // Re-schedule next run timestamp
      let intervalMs = 60 * 60 * 1000; // Hourly
      if (scheduler.frequency === "daily") {
        intervalMs = 24 * 60 * 60 * 1000;
      }
      
      dbInstance.updateScheduler({
        lastRunAt: now.toISOString(),
        nextRunAt: new Date(now.getTime() + intervalMs).toISOString()
      });

      // Asynchronously handle the queue items
      processPendingQueue().catch(err => {
        console.error("Scheduler queue run failure:", err);
      });
    }
  }, 30000);

  // 11. Factory Reset / DB Seed
  app.post("/api/reset", (req: Request, res: Response) => {
    dbInstance.clearAllData();
    res.json({ success: true, message: "Database reset to initial curated seeds completed." });
  });

  // Vite Integration & Static Assets Serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    console.log("Vite development server middleware loaded.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`VertexHire OS server running locally at http://localhost:${PORT}`);
    dbInstance.addLog("info", "SYSTEM", "VertexHire Core Webhook Server listening on port 3000.");
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
