import { dbInstance, Candidate, Job } from "../db";

export class EmployerNotifierService {
  /**
   * Dispatches notifications to recruiter desks alerting them of highly aligned, ready candidates.
   */
  public static notify(candidate: Candidate, job: Job, score: number): void {
    dbInstance.addLog(
      "info",
      "SYSTEM",
      `[Employer Desk Dispatch] Dispatched high-fidelity talent match notification to ${job.company} recruiters for candidate "${candidate.name}" on "${job.title}" (Alignment: ${score}%)`
    );
  }
}
