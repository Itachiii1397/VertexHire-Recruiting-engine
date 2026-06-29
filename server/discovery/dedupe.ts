import { dbInstance, Job } from "../db";
import { cosineSimilarity } from "../gemini";

export interface DedupeResult {
  isDuplicate: boolean;
  duplicateJob: Job | null;
  similarityScore: number;
  reason?: string;
}

export class JobDeduplicationService {
  /**
   * Evaluates if a newly crawled job is a duplicate of any active database jobs.
   */
  public static async evaluate(newJob: Partial<Job>, embedding?: number[]): Promise<DedupeResult> {
    const existingJobs = dbInstance.getJobs();

    // 1. Direct apply URL matches
    if (newJob.applyUrl) {
      const match = existingJobs.find(j => j.applyUrl === newJob.applyUrl);
      if (match) {
        return {
          isDuplicate: true,
          duplicateJob: match,
          similarityScore: 100,
          reason: "Identical Apply URL detected."
        };
      }
    }

    // 2. Exact Title + Company matches
    if (newJob.title && newJob.company) {
      const match = existingJobs.find(j => 
        j.company.toLowerCase() === newJob.company!.toLowerCase() &&
        j.title.toLowerCase() === newJob.title!.toLowerCase() &&
        (j.location || "").toLowerCase().split(",")[0] === (newJob.location || "").toLowerCase().split(",")[0]
      );
      if (match) {
        return {
          isDuplicate: true,
          duplicateJob: match,
          similarityScore: 98,
          reason: "Identical Company, Title and Location fingerprint match."
        };
      }
    }

    // 3. Normalized Title + Company matches
    if (newJob.normalizedTitle && newJob.company) {
      const match = existingJobs.find(j => 
        j.company.toLowerCase() === newJob.company!.toLowerCase() &&
        j.normalizedTitle.toLowerCase() === newJob.normalizedTitle!.toLowerCase() &&
        (j.location || "").toLowerCase().split(",")[0] === (newJob.location || "").toLowerCase().split(",")[0]
      );
      if (match) {
        return {
          isDuplicate: true,
          duplicateJob: match,
          similarityScore: 95,
          reason: "Identical Company, Normalized Taxonomy and Location match."
        };
      }
    }

    // 4. Semantic Similarity check via vector embeddings
    if (embedding && embedding.length > 0) {
      for (const match of existingJobs) {
        if (match.embedding && match.embedding.length === embedding.length) {
          const sim = cosineSimilarity(embedding, match.embedding);
          if (sim >= 0.96) {
            return {
              isDuplicate: true,
              duplicateJob: match,
              similarityScore: Math.round(sim * 100),
              reason: `High semantic embedding similarity: ${Math.round(sim * 100)}%`
            };
          }
        }
      }
    }

    return {
      isDuplicate: false,
      duplicateJob: null,
      similarityScore: 0
    };
  }

  /**
   * Intelligently merges updates into an existing job record.
   */
  public static merge(existing: Job, update: Partial<Job>): Job {
    const updatedSkills = Array.from(new Set([...existing.skills, ...(update.skills || [])]));
    
    return {
      ...existing,
      description: update.description || existing.description,
      salary: update.salary && update.salary !== "Disclosed during interview" ? update.salary : existing.salary,
      skills: updatedSkills,
      qualityScore: Math.max(existing.qualityScore, update.qualityScore || 0)
    };
  }
}
