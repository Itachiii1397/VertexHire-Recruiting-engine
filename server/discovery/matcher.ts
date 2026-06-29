import { dbInstance, MatchRecord, Job, Candidate } from "../db";
import { getGeminiClient, cosineSimilarity } from "../gemini";

export interface RichMatchResult extends MatchRecord {
  certificationsNeeded: string[];
  interviewPrepQuestion: string;
  learningRecommendations: string[];
  priorityRank: "High" | "Medium" | "Low";
}

export class SemanticMatcherService {
  /**
   * Autonomously evaluates a candidate's fit for an incoming job.
   */
  public static async calculateMatch(candidate: Candidate, job: Job): Promise<RichMatchResult> {
    const ai = getGeminiClient();
    
    // Fallback heuristic matching logic
    const strengths: string[] = [];
    const gaps: string[] = [];
    
    candidate.skills.forEach(skill => {
      if (job.skills.some(js => js.toLowerCase().includes(skill.toLowerCase()) || skill.toLowerCase().includes(js.toLowerCase()))) {
        strengths.push(skill);
      }
    });

    job.skills.forEach(js => {
      if (!candidate.skills.some(cs => cs.toLowerCase().includes(js.toLowerCase()) || js.toLowerCase().includes(cs.toLowerCase()))) {
        gaps.push(js);
      }
    });

    let score = 50;
    if (job.skills.length > 0) {
      score = Math.round((strengths.length / job.skills.length) * 100);
    }
    // Boost/bound score
    score = Math.max(30, Math.min(98, score + 15));

    const learningRecs = gaps.map(g => `Complete project work or certification in: ${g}`);
    const certs = gaps.slice(0, 2).map(g => `${g} Certified Developer`);
    const priorityRank = score >= 80 ? "High" : score >= 60 ? "Medium" : "Low";

    const defaultMatch: RichMatchResult = {
      id: `match_${candidate.id}_${job.id}_${Date.now()}`,
      candidateId: candidate.id,
      jobId: job.id,
      score,
      strengths: strengths.length > 0 ? strengths : ["General Software Engineering"],
      gaps: gaps.length > 0 ? gaps : ["No major technical skill gaps discovered!"],
      recommendation: `Candidate displays ${score}% alignment with core job specifications. Recommend advancing to technical screening.`,
      matchedAt: new Date().toISOString(),
      certificationsNeeded: certs.length > 0 ? certs : ["None required"],
      interviewPrepQuestion: `Describe a recent project where you successfully demonstrated: ${strengths.slice(0, 2).join(" and ") || "General systems design"}.`,
      learningRecommendations: learningRecs.length > 0 ? learningRecs : ["All core skills covered. Focus on interview alignment."],
      priorityRank
    };

    if (!ai) {
      return defaultMatch;
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Perform a semantic match audit comparing this Candidate Resume against this Job Description.
        
        Candidate:
        Name: ${candidate.name}
        Skills: ${candidate.skills.join(", ")}
        Resume Excerpt: "${candidate.resumeText.slice(0, 1500)}"
        
        Job:
        Title: ${job.title}
        Company: ${job.company}
        Required Skills: ${job.skills.join(", ")}
        Description: "${job.description.slice(0, 1500)}"
        
        Generate a detailed matching report in strict JSON format.
        Return JSON schema exactly:
        {
          "score": 0-100 percentage match,
          "strengths": ["Key candidate strength 1", "Strength 2"],
          "gaps": ["Technical skill or experience gap 1", "Gap 2"],
          "recommendation": "Summary recruiter guidance",
          "certificationsNeeded": ["Suggested professional certs to bridge gaps"],
          "interviewPrepQuestion": "Targeted tough technical interview question based on this role and the candidate's gaps/strengths",
          "learningRecommendations": ["Direct concrete actions to take (e.g. read official documentation on X)"]
        }`,
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
          systemInstruction: "You are a professional recruiting coordinator. Always output exact, valid JSON according to the schema provided."
        }
      });

      const data = JSON.parse(response.text?.trim() || "{}");
      return {
        ...defaultMatch,
        score: typeof data.score === "number" ? data.score : defaultMatch.score,
        strengths: data.strengths || defaultMatch.strengths,
        gaps: data.gaps || defaultMatch.gaps,
        recommendation: data.recommendation || defaultMatch.recommendation,
        certificationsNeeded: data.certificationsNeeded || defaultMatch.certificationsNeeded,
        interviewPrepQuestion: data.interviewPrepQuestion || defaultMatch.interviewPrepQuestion,
        learningRecommendations: data.learningRecommendations || defaultMatch.learningRecommendations,
        priorityRank: (data.score >= 80) ? "High" : (data.score >= 60) ? "Medium" : "Low"
      };
    } catch (err) {
      console.error("AI Semantic Match Calculation failed, using rule-based metrics:", err);
      return defaultMatch;
    }
  }

  /**
   * Run matching across all candidates for a newly registered job, persisting matches and logs.
   */
  public static async runMatchingForJob(job: Job): Promise<void> {
    const candidates = dbInstance.getCandidates();
    dbInstance.addLog("info", "MATCHER", `Triggering background semantic matching evaluations for Job "${job.title}" against ${candidates.length} candidate profiles.`);

    for (const cand of candidates) {
      try {
        const result = await this.calculateMatch(cand, job);
        dbInstance.createMatch(result);
        dbInstance.addLog("info", "MATCHER", `Successfully enqueued semantic fit evaluation for "${cand.name}" on "${job.title}". Match alignment score: ${result.score}%`);
      } catch (err) {
        console.error(`Match calculation failed for candidate ${cand.id} on job ${job.id}:`, err);
      }
    }
  }
}
