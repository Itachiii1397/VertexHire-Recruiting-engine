import { GoogleGenAI, Type } from "@google/genai";

let aiInstance: GoogleGenAI | null = null;

// Lazy initialization of Gemini client to prevent crash on startup if key is missing
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    console.warn("GEMINI_API_KEY is not configured or has default placeholder. Falling back to rule-based engine.");
    return null;
  }
  if (!aiInstance) {
    try {
      aiInstance = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    } catch (err) {
      console.error("Failed to initialize GoogleGenAI client:", err);
      return null;
    }
  }
  return aiInstance;
}

export interface ExtractedJob {
  title: string;
  normalizedTitle: string;
  company: string;
  location: string;
  salary: string;
  experience: string;
  skills: string[];
  employmentType: string;
  workMode: "Remote" | "Hybrid" | "On-site";
  applyUrl: string;
  description: string;
  qualityScore: number;
  qualityMetrics: {
    hasSalary: boolean;
    hasSkills: boolean;
    hasExperience: boolean;
    hasDescription: boolean;
    isSpam: boolean;
  };
}

// 1. Normalize Title using Gemini or Fallback
export async function normalizeJobTitle(title: string): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    // Rule-based fallback
    let t = title.toLowerCase();
    if (t.includes("react") || t.includes("frontend") || t.includes("front-end")) return "Frontend Engineer";
    if (t.includes("backend") || t.includes("back-end") || t.includes("node")) return "Backend Engineer";
    if (t.includes("fullstack") || t.includes("full stack") || t.includes("full-stack")) return "Full Stack Engineer";
    if (t.includes("data scientist") || t.includes("data science")) return "Data Scientist";
    if (t.includes("ml") || t.includes("machine learning") || t.includes("ai")) return "AI/ML Engineer";
    if (t.includes("product manager") || t.includes("pm")) return "Product Manager";
    if (t.includes("devops") || t.includes("site reliability") || t.includes("sre")) return "DevOps Engineer";
    return title.split(/[-|,(]/)[0].trim(); // Extract main title prefix
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Normalize this messy job title into a standard industry role title (e.g. "Software Engineer", "Full Stack Engineer", "Product Manager", "Data Scientist", "Sales Executive"). Keep it concise and professional.\n\nMessy title: "${title}"`,
      config: {
        temperature: 0.1,
        systemInstruction: "You are a professional recruiting taxonomist. Output only the normalized job title, nothing else.",
      },
    });
    return response.text?.trim() || title;
  } catch (e) {
    console.error("Gemini Title Normalization failed:", e);
    return title;
  }
}

// 2. Extract Structured Fields from job page HTML/Text
export async function extractStructuredJob(rawText: string, url: string, companyName: string): Promise<ExtractedJob> {
  const ai = getGeminiClient();

  const mockExtract = (): ExtractedJob => {
    // Fallback heuristic-based extraction
    const hasSalary = rawText.includes("$") || rawText.toLowerCase().includes("salary") || rawText.toLowerCase().includes("lpa") || rawText.toLowerCase().includes("usd");
    const titleMatch = rawText.match(/(?:Job Title|Role|Position):\s*([^\n]+)/i) || rawText.match(/^([^\n]+)/);
    const title = titleMatch ? titleMatch[1].trim() : "Software Engineer";
    
    const skills: string[] = [];
    ["react", "node", "typescript", "python", "javascript", "postgres", "aws", "docker", "kubernetes", "java", "c++", "go", "solidity"].forEach(s => {
      if (rawText.toLowerCase().includes(s)) skills.push(s.toUpperCase());
    });
    if (skills.length === 0) skills.push("Software Engineering");

    const isRemote = rawText.toLowerCase().includes("remote") || rawText.toLowerCase().includes("work from home");
    const isHybrid = rawText.toLowerCase().includes("hybrid") || rawText.toLowerCase().includes("flexible working");
    const workMode = isRemote ? "Remote" : isHybrid ? "Hybrid" : "On-site";

    const isSpam = rawText.toLowerCase().includes("crypto scam") || rawText.toLowerCase().includes("make money fast") || rawText.length < 150;

    // Calculate quality score
    let score = 50;
    if (hasSalary) score += 15;
    if (skills.length >= 3) score += 15;
    if (rawText.length > 500) score += 15;
    if (isSpam) score = 10;

    return {
      title,
      normalizedTitle: title,
      company: companyName || "Inbound Career Discoverer",
      location: rawText.match(/(?:Location|City):\s*([^\n]+)/i)?.[1].trim() || (isRemote ? "Remote" : "Bengaluru, India"),
      salary: rawText.match(/(?:Salary|Compensation|Pay):\s*([^\n]+)/i)?.[1].trim() || "Competitive / Not disclosed",
      experience: rawText.match(/(?:Experience|Yrs|Years):\s*([^\n]+)/i)?.[1].trim() || "2+ years",
      skills,
      employmentType: rawText.toLowerCase().includes("contract") ? "Contract" : rawText.toLowerCase().includes("intern") ? "Internship" : "Full-time",
      workMode,
      applyUrl: url,
      description: rawText.slice(0, 1500),
      qualityScore: score,
      qualityMetrics: {
        hasSalary,
        hasSkills: skills.length > 0,
        hasExperience: rawText.toLowerCase().includes("experience") || rawText.toLowerCase().includes("years"),
        hasDescription: rawText.length > 200,
        isSpam,
      },
    };
  };

  if (!ai) {
    const job = mockExtract();
    job.normalizedTitle = await normalizeJobTitle(job.title);
    return job;
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Analyze this raw job posting text and extract structured recruitment attributes.\n\n--- RAW TEXT ---\n${rawText}\n--- END RAW TEXT ---`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["title", "company", "location", "salary", "experience", "skills", "employmentType", "workMode", "description", "isSpam"],
          properties: {
            title: { type: Type.STRING, description: "Official job title" },
            company: { type: Type.STRING, description: "Name of the hiring company" },
            location: { type: Type.STRING, description: "Primary work location/city" },
            salary: { type: Type.STRING, description: "Disclosed salary range, or 'Not Disclosed' if missing" },
            experience: { type: Type.STRING, description: "Required experience, e.g. '3-5 years'" },
            skills: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: "Extracted technical and professional skills required" 
            },
            employmentType: { type: Type.STRING, description: "Full-time, Part-time, Internship, or Contract" },
            workMode: { 
              type: Type.STRING, 
              enum: ["Remote", "Hybrid", "On-site"], 
              description: "Workplace mode classification" 
            },
            description: { type: Type.STRING, description: "Clean job summary description" },
            isSpam: { type: Type.BOOLEAN, description: "Is this job posting spam, low quality, a duplicate template, or unsafe?" }
          }
        },
        systemInstruction: `You are an AI-powered Talent Intelligence parser. Your goal is to extract complete structured information from career pages. Clean up layout noises, boilerplate footers, and extract only the relevant job traits. If the raw text is blank, incoherent, or is a system error message, set isSpam=true.`,
      },
    });

    const parsed = JSON.parse(response.text?.trim() || "{}");
    
    // Scoring and evaluation metrics
    const hasSalary = parsed.salary && parsed.salary !== "Not Disclosed" && parsed.salary !== "";
    const hasSkills = Array.isArray(parsed.skills) && parsed.skills.length > 0;
    const hasExperience = parsed.experience && parsed.experience !== "";
    const hasDescription = parsed.description && parsed.description.length > 100;
    
    let qualityScore = 40;
    if (hasSalary) qualityScore += 15;
    if (hasSkills) qualityScore += 15;
    if (hasExperience) qualityScore += 15;
    if (hasDescription) qualityScore += 15;
    if (parsed.isSpam) qualityScore = 10;

    const normalized = await normalizeJobTitle(parsed.title);

    return {
      title: parsed.title || "Unknown Job",
      normalizedTitle: normalized,
      company: parsed.company || companyName || "Unknown Company",
      location: parsed.location || "On-site",
      salary: parsed.salary || "Competitive",
      experience: parsed.experience || "Not specified",
      skills: parsed.skills || [],
      employmentType: parsed.employmentType || "Full-time",
      workMode: parsed.workMode || "On-site",
      applyUrl: url,
      description: parsed.description || "",
      qualityScore,
      qualityMetrics: {
        hasSalary,
        hasSkills,
        hasExperience,
        hasDescription,
        isSpam: !!parsed.isSpam
      }
    };
  } catch (err) {
    console.error("Gemini AI parse failed, falling back to heuristics:", err);
    const job = mockExtract();
    job.normalizedTitle = await normalizeJobTitle(job.title);
    return job;
  }
}

// 3. Generate Embedding
export async function getEmbedding(text: string): Promise<number[]> {
  const ai = getGeminiClient();
  if (!ai) {
    // Return mock static embedding vector (dimension 1536/768) based on content tokenization
    // Simple deterministic vector for consistent matching on mock mode
    const vector = new Array(768).fill(0);
    const words = text.toLowerCase().split(/\W+/);
    words.forEach((word, idx) => {
      let hash = 0;
      for (let i = 0; i < word.length; i++) {
        hash = (hash << 5) - hash + word.charCodeAt(i);
        hash |= 0; // Convert to 32bit integer
      }
      const position = Math.abs(hash) % 768;
      vector[position] += 1;
    });
    // Normalize vector
    const mag = Math.sqrt(vector.reduce((sum, val) => sum + val * val, 0)) || 1;
    return vector.map(v => v / mag);
  }

  try {
    const response = await ai.models.embedContent({
      model: "gemini-embedding-2-preview",
      contents: text,
    });
    return (response as any).embedding?.values || [];
  } catch (err) {
    console.error("Embedding generation failed:", err);
    // Simple mock embedding fallback
    const vector = new Array(768).fill(0.01);
    return vector;
  }
}

// 4. Cosine Similarity Calculator
export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length !== vecB.length || vecA.length === 0) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// 5. Score Resume Against Job Skills & Traits (Matching Engine)
export async function analyzeMatchStrength(resumeText: string, jobDesc: string): Promise<{
  score: number;
  strengths: string[];
  gaps: string[];
  recommendation: string;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    // High-fidelity fallback rule-based analyzer
    const cleanResume = resumeText.toLowerCase();
    const cleanJob = jobDesc.toLowerCase();

    // Match skills
    const possibleSkills = ["react", "node", "typescript", "javascript", "python", "aws", "docker", "kubernetes", "postgres", "sql", "graphql", "machine learning", "ai", "java", "css", "html"];
    const matched: string[] = [];
    const missing: string[] = [];

    possibleSkills.forEach(skill => {
      const inJob = cleanJob.includes(skill);
      const inResume = cleanResume.includes(skill);
      if (inJob && inResume) {
        matched.push(skill.toUpperCase());
      } else if (inJob && !inResume) {
        missing.push(skill.toUpperCase());
      }
    });

    const matchedScore = matched.length;
    const totalDesired = matched.length + missing.length || 1;
    let score = Math.round((matchedScore / totalDesired) * 100);
    // Add default baseline
    score = Math.max(35, Math.min(score, 95));

    return {
      score,
      strengths: matched.length > 0 ? matched : ["General Software Engineering"],
      gaps: missing.length > 0 ? missing : ["Niche framework alignments"],
      recommendation: score > 75 
        ? "Excellent candidate match. Strong core tech stack synergy. Recommend fast-track technical interview."
        : "Moderate alignment. Candidate possesses baseline tools but lacks specialized credentials specified. Consider for standard funnel.",
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: `Compare this Candidate Resume against the Job Description. Assess alignment percentage, strengths matching, skills gap, and offer a short recommendation.\n\n--- RESUME ---\n${resumeText}\n\n--- JOB DESCRIPTION ---\n${jobDesc}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["score", "strengths", "gaps", "recommendation"],
          properties: {
            score: { type: Type.INTEGER, description: "Job match percentage score (0 to 100)" },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Matching strengths and key technical alignments" },
            gaps: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Missing skills, experience levels, or capability gaps" },
            recommendation: { type: Type.STRING, description: "Strategic professional hiring recommendation summary" }
          }
        },
        systemInstruction: "You are an expert HR Talent Analytics engine. Evaluate skill mapping objectively, ensuring you list concrete technical and domain matches and gaps.",
      },
    });

    return JSON.parse(response.text?.trim() || '{"score": 50, "strengths": ["Extracted"], "gaps": ["Missing"], "recommendation": "Review required"}');
  } catch (err) {
    console.error("Gemini AnalyzeMatch failed:", err);
    return {
      score: 65,
      strengths: ["General developer experience"],
      gaps: ["Advanced system architecture specifications"],
      recommendation: "System failed to analyze via AI, computed standard 65% baseline match score.",
    };
  }
}
