import { dbInstance, Job } from "./db";
import { extractStructuredJob, getEmbedding, cosineSimilarity, analyzeMatchStrength } from "./gemini";

export interface PipelineResult {
  status: "success" | "rejected_spam" | "merged_duplicate";
  job: Job | null;
  message: string;
  isDuplicate: boolean;
  duplicateOfId?: string;
}

/**
 * Normalizes, scores, checks for duplicates, generates embeddings, and saves a crawled job listing.
 */
export async function processCrawledJob(
  rawText: string,
  url: string,
  companyName: string,
  sourceCrawlerId?: string
): Promise<PipelineResult> {
  // 1. Audit Ingestion Attempt
  dbInstance.addLog(
    "info",
    "PIPELINE",
    `Started pipeline processing for crawled listing from ${companyName}. Text size: ${rawText.length} chars.`
  );

  try {
    // 2. Perform AI Extraction (including spam checking, quality scoring, title normalization)
    const extracted = await extractStructuredJob(rawText, url, companyName);

    // 3. Determine if the posting is an exception requiring human review
    const isException = extracted.qualityMetrics.isSpam || extracted.qualityScore < 75 || !extracted.qualityMetrics.hasSalary || !extracted.qualityMetrics.hasSkills;
    const jobStatus = isException ? "review" : "active";

    if (isException) {
      dbInstance.addLog(
        "warning",
        "PIPELINE",
        `Flagged job listing from ${companyName} (${extracted.title}) as requiring human review. Quality Score: ${extracted.qualityScore}`
      );
    }

    // 4. Duplicate Detection (Fingerprinting & Semantic Similarity)
    const existingJobs = dbInstance.getJobs();
    
    // Check A: URL match
    const urlMatch = existingJobs.find(j => j.applyUrl === url);
    if (urlMatch) {
      dbInstance.addLog(
        "info",
        "PIPELINE",
        `Duplicate detected via identical Apply URL for ${extracted.title} at ${extracted.company}. Merging details.`
      );
      
      // Update existing job's description and timestamp
      dbInstance.updateJob(urlMatch.id, {
        description: extracted.description,
        qualityScore: Math.max(urlMatch.qualityScore, extracted.qualityScore),
        status: urlMatch.status === "review" ? "review" : jobStatus
      });

      return {
        status: "merged_duplicate",
        job: urlMatch,
        message: `Identical URL found. Automatically merged and refreshed database entry.`,
        isDuplicate: true,
        duplicateOfId: urlMatch.id,
      };
    }

    // Check B: Exact Title + Company + Location Match or high similarity
    const titleCompanyMatch = existingJobs.find(j => 
      j.company.toLowerCase() === extracted.company.toLowerCase() &&
      (j.title.toLowerCase() === extracted.title.toLowerCase() || 
       j.normalizedTitle.toLowerCase() === extracted.normalizedTitle.toLowerCase()) &&
      j.location.toLowerCase().split(",")[0] === extracted.location.toLowerCase().split(",")[0]
    );

    if (titleCompanyMatch) {
      dbInstance.addLog(
        "info",
        "PIPELINE",
        `Duplicate detected via Company+Title fingerprint matching for ${extracted.title} at ${extracted.company}. Merging details.`
      );

      dbInstance.updateJob(titleCompanyMatch.id, {
        description: extracted.description,
        qualityScore: Math.max(titleCompanyMatch.qualityScore, extracted.qualityScore),
        status: titleCompanyMatch.status === "review" ? "review" : jobStatus
      });

      return {
        status: "merged_duplicate",
        job: titleCompanyMatch,
        message: `Similar position already active for ${extracted.company}. Deduplicated and merged.`,
        isDuplicate: true,
        duplicateOfId: titleCompanyMatch.id,
      };
    }

    // 5. Generate Vector Embeddings for Semantic Searching & Matching
    dbInstance.addLog("info", "PIPELINE", `Generating AI semantic vector embeddings for job: "${extracted.title}"`);
    const embeddingText = `${extracted.title} ${extracted.normalizedTitle} ${extracted.company} ${extracted.location} ${extracted.skills.join(", ")} ${extracted.description}`;
    const embedding = await getEmbedding(embeddingText);

    // Check C: Semantic Cosine Similarity (Deduplication of copy-pasted or slightly altered postings)
    if (embedding.length > 0) {
      for (const j of existingJobs) {
        if (j.embedding && j.embedding.length === embedding.length && j.company.toLowerCase() === extracted.company.toLowerCase()) {
          const similarity = cosineSimilarity(embedding, j.embedding);
          if (similarity > 0.88) { // Extremely high textual similarity
            dbInstance.addLog(
              "info",
              "PIPELINE",
              `Deduplicated "${extracted.title}" against existing ID ${j.id} via high cosine similarity (${Math.round(similarity * 100)}%).`
            );
            return {
              status: "merged_duplicate",
              job: j,
              message: `High semantic match (${Math.round(similarity * 100)}% similarity) detected with active job. Deduplicated.`,
              isDuplicate: true,
              duplicateOfId: j.id,
            };
          }
        }
      }
    }

    // 6. Save validated, enriched job to database
    const savedJob = dbInstance.createJob({
      title: extracted.title,
      normalizedTitle: extracted.normalizedTitle,
      company: extracted.company,
      location: extracted.location,
      salary: extracted.salary,
      experience: extracted.experience,
      skills: extracted.skills,
      employmentType: extracted.employmentType,
      workMode: extracted.workMode,
      applyUrl: url,
      description: extracted.description,
      qualityScore: extracted.qualityScore,
      qualityMetrics: extracted.qualityMetrics,
      status: jobStatus,
      embedding,
      crawledFrom: url
    });

    dbInstance.addLog(
      "info",
      "PIPELINE",
      `Successfully ingested job "${savedJob.title}" with status: "${savedJob.status.toUpperCase()}" (Quality score: ${savedJob.qualityScore}/100)`
    );

    // 7. Auto candidate-matching trigger for all candidates
    const candidates = dbInstance.getCandidates();
    if (candidates.length > 0) {
      dbInstance.addLog(
        "info",
        "MATCHER",
        `Initiating asynchronous background compatibility matches for ${candidates.length} candidates against newly crawled "${savedJob.title}"`
      );
      
      for (const cand of candidates) {
        try {
          const comparison = await analyzeMatchStrength(cand.resumeText, savedJob.description);
          dbInstance.createMatch({
            candidateId: cand.id,
            jobId: savedJob.id,
            score: comparison.score,
            strengths: comparison.strengths,
            gaps: comparison.gaps,
            recommendation: comparison.recommendation
          });
        } catch (matchErr: any) {
          console.error(`Auto candidate match failed for ${cand.name}:`, matchErr);
        }
      }
    }

    return {
      status: isException ? "rejected_spam" : "success",
      job: savedJob,
      message: isException 
        ? `Job parsed with warnings and routed to review queue (Score: ${extracted.qualityScore}/100)`
        : `Job parsing completed successfully. Saved as active listing.`,
      isDuplicate: false,
    };

  } catch (err: any) {
    dbInstance.addLog("error", "PIPELINE", `Pipeline ingestion crashed: ${err.message || err}`);
    throw err;
  }
}
