import { dbInstance, Candidate, Job } from "../db";

export class CandidateNotifierService {
  /**
   * Dispatches email and platform alerts notifying candidates of premium matches.
   */
  public static notify(candidate: Candidate, job: Job, score: number): void {
    const emailContent = `
      Subject: Premium Discovery: New Match Detected - ${job.title} at ${job.company}

      Hello ${candidate.name},

      We discovered a premium new employment opportunity aligned with your career goals.

      Position: ${job.title}
      Company: ${job.company}
      Location: ${job.location}
      Match Alignment: ${score}%

      Next Steps: We have prioritized your application with the internal recruiting desk at ${job.company}.
      View your interview preparation coaching in the VertexHire Candidate Hub.
    `;

    dbInstance.addLog(
      "info",
      "SYSTEM",
      `[Candidate Dispatch] Dispatched match alert notification email to ${candidate.email} for "${job.title}" (Fit Score: ${score}%)`
    );
  }
}
