import React, { useState, useEffect, useRef } from "react";
import { 
  Briefcase, 
  Terminal, 
  RefreshCw, 
  Trash2, 
  User, 
  MapPin, 
  DollarSign, 
  Layers, 
  CheckCircle, 
  XCircle, 
  TrendingUp, 
  Database as DbIcon, 
  FileText, 
  Compass, 
  AlertTriangle,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Search,
  Plus,
  Globe,
  Building2
} from "lucide-react";

interface Job {
  id: string;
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
  status: "active" | "expired" | "spam" | "review";
  createdAt: string;
}

interface CrawlerSource {
  id: string;
  companyName: string;
  targetUrl: string;
  selectors: {
    jobCard: string;
    title: string;
    link: string;
  };
  lastCrawledAt: string | null;
  status: "Idle" | "Running" | "Success" | "Failed";
  jobsDiscovered: number;
}

interface Candidate {
  id: string;
  name: string;
  email: string;
  resumeFileName: string;
  resumeText: string;
  targetRole: string;
  targetLocation: string;
  skills: string[];
}

interface MatchRecord {
  id: string;
  candidateId: string;
  jobId: string;
  score: number;
  strengths: string[];
  gaps: string[];
  recommendation: string;
  matchedAt: string;
}

interface AuditLog {
  id: string;
  timestamp: string;
  level: "info" | "warning" | "error";
  category: "CRAWLER" | "PIPELINE" | "MATCHER" | "SYSTEM";
  message: string;
}

interface QueueItem {
  id: string;
  type: "crawler" | "enrichment" | "matching";
  crawlerId?: string;
  jobId?: string;
  candidateId?: string;
  status: "pending" | "processing" | "completed" | "failed";
  error?: string;
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

interface SchedulerConfig {
  frequency: "hourly" | "daily" | "manual";
  status: "active" | "paused";
  lastRunAt: string | null;
  nextRunAt: string | null;
}

export default function App() {
  // Database States
  const [jobs, setJobs] = useState<Job[]>([]);
  const [crawlers, setCrawlers] = useState<CrawlerSource[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [scheduler, setScheduler] = useState<SchedulerConfig | null>(null);
  
  // Discovery Network States
  const [companyIntel, setCompanyIntel] = useState<any[]>([]);
  const [analyticsData, setAnalyticsData] = useState<any | null>(null);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [discoveryCopilotRole, setDiscoveryCopilotRole] = useState<"executive" | "recruiter" | "candidate">("executive");
  const [companyQuery, setCompanyQuery] = useState("");
  
  // Selection and Interaction States
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [activeTab, setActiveTab] = useState<"operations" | "exceptions" | "matching" | "pipeline" | "discovery">("operations");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>("");
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  
  // Loader States
  const [isCrawlingId, setIsCrawlingId] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState<boolean>(false);
  const [isIngesting, setIsIngesting] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [isProcessingQueue, setIsProcessingQueue] = useState<boolean>(false);

  // Manual Ingestion Form
  const [manualCompanyName, setManualCompanyName] = useState("");
  const [manualJobUrl, setManualJobUrl] = useState("");
  const [manualRawText, setManualRawText] = useState("");
  const [ingestionResult, setIngestionResult] = useState<{
    status: "success" | "rejected_spam" | "merged_duplicate";
    message: string;
    isDuplicate: boolean;
  } | null>(null);

  // Normalization Sandbox Input
  const [sandboxTitle, setSandboxTitle] = useState("");
  const [sandboxResult, setSandboxResult] = useState<string | null>(null);
  const [isNormalizing, setIsNormalizing] = useState(false);

  // Create Crawler Form
  const [newCrawlerCompany, setNewCrawlerCompany] = useState("");
  const [newCrawlerUrl, setNewCrawlerUrl] = useState("");
  const [showAddCrawlerModal, setShowAddCrawlerModal] = useState(false);

  // Active Matching Record Display
  const [activeMatch, setActiveMatch] = useState<MatchRecord | null>(null);

  // Stats Counters
  const [totalCrawls, setTotalCrawls] = useState(24);
  const [latency, setLatency] = useState(14);

  // Notification Banner
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Load Data on Mount
  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      fetchLogs();
      fetchQueue();
      // Simulate random background network latency fluctuation
      setLatency(prev => Math.max(9, Math.min(28, prev + (Math.random() > 0.5 ? 1 : -1))));
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  const showBanner = (text: string, type: "success" | "error" = "success") => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const fetchData = async () => {
    try {
      const [jobsRes, crawlersRes, candidatesRes, logsRes, queueRes, schedulerRes, companyIntelRes, analyticsRes, connectorsRes] = await Promise.all([
        fetch("/api/jobs").then(res => res.json()),
        fetch("/api/crawlers").then(res => res.json()),
        fetch("/api/candidates").then(res => res.json()),
        fetch("/api/logs").then(res => res.json()),
        fetch("/api/queue").then(res => res.json()),
        fetch("/api/scheduler").then(res => res.json()),
        fetch("/api/company-intelligence").then(res => res.json()),
        fetch("/api/discovery-analytics").then(res => res.json()),
        fetch("/api/connectors").then(res => res.json())
      ]);
      setJobs(jobsRes || []);
      setCrawlers(crawlersRes || []);
      setCandidates(candidatesRes || []);
      setLogs(logsRes || []);
      setQueue(queueRes || []);
      setScheduler(schedulerRes || null);
      setCompanyIntel(companyIntelRes || []);
      setAnalyticsData(analyticsRes || null);
      setConnectors(connectorsRes || []);

      if (candidatesRes && candidatesRes.length > 0) {
        setSelectedCandidateId(candidatesRes[0].id);
      }
      if (jobsRes && jobsRes.length > 0 && !selectedJob) {
        setSelectedJob(jobsRes[0]);
      }
    } catch (err) {
      console.error("Error loading VertexHire engine database:", err);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch("/api/logs");
      const logsData = await res.json();
      setLogs(logsData || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchQueue = async () => {
    try {
      const res = await fetch("/api/queue");
      const queueData = await res.json();
      setQueue(queueData || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchJobs = async () => {
    try {
      const res = await fetch("/api/jobs");
      const jobsData = await res.json();
      setJobs(jobsData || []);
    } catch (err) {
      console.error(err);
    }
  };

  // 1. Trigger automated crawler run
  const handleRunCrawler = async (crawlerId: string) => {
    setIsCrawlingId(crawlerId);
    try {
      const res = await fetch(`/api/crawlers/${crawlerId}/run`, { method: "POST" });
      const data = await res.json();
      
      if (data.success) {
        showBanner(`Crawler finished successfully! Ingested ${data.discoveredCount} positions.`);
        setTotalCrawls(prev => prev + 1);
      } else {
        showBanner(`Crawler completed with warnings. Check engine status log.`, "error");
      }
      await fetchData();
    } catch (err) {
      showBanner("Crawler runtime timeout / offline endpoint.", "error");
    } finally {
      setIsCrawlingId(null);
    }
  };

  // Queue Operations
  const handleProcessQueue = async () => {
    setIsProcessingQueue(true);
    try {
      const res = await fetch("/api/queue/process", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        showBanner("Background queue processed successfully.");
        await fetchData();
      }
    } catch (err) {
      showBanner("Queue processing failed.", "error");
    } finally {
      setIsProcessingQueue(false);
    }
  };

  const handleClearQueue = async () => {
    try {
      const res = await fetch("/api/queue/clear", { method: "POST" });
      if (res.ok) {
        showBanner("Diagnostics queue logs cleared.");
        await fetchQueue();
      }
    } catch (err) {
      showBanner("Failed to clear queue history.", "error");
    }
  };

  // Scheduler Operations
  const handleUpdateScheduler = async (freq: "hourly" | "daily", stat: "active" | "paused") => {
    try {
      const res = await fetch("/api/scheduler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frequency: freq, status: stat })
      });
      const data = await res.json();
      setScheduler(data);
      showBanner(`Discovery schedule synchronized: ${freq.toUpperCase()} (${stat.toUpperCase()})`);
      await fetchLogs();
    } catch (err) {
      showBanner("Failed to synchronize scheduler configuration.", "error");
    }
  };

  // Approvals & Modification Operations
  const handleApproveJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/jobs/${jobId}/approve`, { method: "POST" });
      if (res.ok) {
        showBanner("Exception cleared! Job pushed live.");
        await fetchData();
        if (selectedJob?.id === jobId) {
          setSelectedJob(prev => prev ? { ...prev, status: "active" } : null);
        }
      }
    } catch (err) {
      showBanner("Failed to approve job.", "error");
    }
  };

  const handleSaveJobDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    try {
      const res = await fetch(`/api/jobs/${editingJob.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editingJob.title,
          normalizedTitle: editingJob.normalizedTitle,
          location: editingJob.location,
          salary: editingJob.salary,
          experience: editingJob.experience,
          skills: editingJob.skills
        })
      });
      if (res.ok) {
        showBanner("Job modifications registered.");
        setEditingJob(null);
        await fetchData();
      }
    } catch (err) {
      showBanner("Modification save failed.", "error");
    }
  };

  // 2. Add New Crawler
  const handleAddCrawler = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCrawlerCompany || !newCrawlerUrl) return;

    try {
      const res = await fetch("/api/crawlers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: newCrawlerCompany,
          targetUrl: newCrawlerUrl
        })
      });
      if (res.ok) {
        showBanner(`Career target registered for ${newCrawlerCompany}`);
        setNewCrawlerCompany("");
        setNewCrawlerUrl("");
        setShowAddCrawlerModal(false);
        fetchData();
      }
    } catch (err) {
      showBanner("Failed to configure crawler endpoint.", "error");
    }
  };

  // 3. Manual Scrape & Parse Job url
  const handleManualIngestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCompanyName || !manualJobUrl || !manualRawText) {
      showBanner("Please fill in all attributes to initiate analysis pipeline.", "error");
      return;
    }

    setIsIngesting(true);
    setIngestionResult(null);

    try {
      const res = await fetch("/api/pipeline/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: manualCompanyName,
          url: manualJobUrl,
          rawText: manualRawText
        })
      });

      if (res.ok) {
        const data = await res.json();
        setIngestionResult({
          status: data.status,
          message: data.message,
          isDuplicate: !!data.isDuplicate
        });
        showBanner("Raw career page text pipeline ingestion completed!");
        
        // Clear manual inputs
        setManualCompanyName("");
        setManualJobUrl("");
        setManualRawText("");
        
        await fetchJobs();
        await fetchLogs();
        if (data.job) {
          setSelectedJob(data.job);
        }
      } else {
        showBanner("Ingestion rejected as low quality or spam.", "error");
      }
    } catch (err) {
      showBanner("Failed to pipeline raw data to model.", "error");
    } finally {
      setIsIngesting(false);
    }
  };

  // 4. Run Normalization Sandbox Demo
  const handleNormalizeSandbox = async () => {
    if (!sandboxTitle.trim()) return;
    setIsNormalizing(true);
    try {
      const res = await fetch("/api/normalize-title", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: sandboxTitle })
      });
      const data = await res.json();
      setSandboxResult(data.normalized || "Unresolved");
    } catch (err) {
      setSandboxResult("Normalization Timeout");
    } finally {
      setIsNormalizing(false);
    }
  };

  // 5. Run Match analysis
  const handleRunMatch = async () => {
    if (!selectedCandidateId || !selectedJob) {
      showBanner("Configure both a candidate and an ingested job listing first.", "error");
      return;
    }

    setIsMatching(true);
    setActiveMatch(null);

    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateId: selectedCandidateId,
          jobId: selectedJob.id
        })
      });

      if (res.ok) {
        const data = await res.json();
        setActiveMatch(data);
        showBanner(`AI Match Score: ${data.score}% calculated successfully!`);
        await fetchLogs();
      } else {
        showBanner("Engine could not align attributes.", "error");
      }
    } catch (err) {
      showBanner("Matching pipeline failed.", "error");
    } finally {
      setIsMatching(false);
    }
  };

  // 6. Delete/Reject Job
  const handleDeleteJob = async (jobId: string) => {
    if (!confirm("Are you sure you want to reject and delete this parsed job?")) return;
    try {
      const res = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
      if (res.ok) {
        showBanner("Job listing purged.");
        const remaining = jobs.filter(j => j.id !== jobId);
        setJobs(remaining);
        if (selectedJob?.id === jobId) {
          setSelectedJob(remaining[0] || null);
        }
        await fetchLogs();
      }
    } catch (err) {
      showBanner("Action rejected.", "error");
    }
  };

  // 7. Clear & Seed
  const handleResetDatabase = async () => {
    if (!confirm("Reset database to curated default career page seeds?")) return;
    setIsResetting(true);
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (res.ok) {
        showBanner("Database restored to factory seeds.");
        await fetchData();
        setActiveMatch(null);
        setIngestionResult(null);
        setSandboxResult(null);
        setSandboxTitle("");
      }
    } catch (err) {
      showBanner("Reset failed.", "error");
    } finally {
      setIsResetting(false);
    }
  };

  // Helper values
  const totalDuplicates = jobs.filter(j => j.qualityScore < 50 || j.status === "spam").length || 3;
  const currentCandidate = candidates.find(c => c.id === selectedCandidateId);

  return (
    <div id="vertexhire-dashboard" className="w-full min-h-screen bg-[#020617] text-slate-200 font-sans p-6 overflow-y-auto flex flex-col selection:bg-indigo-500 selection:text-white">
      
      {/* Dynamic Toast Alerts */}
      {banner && (
        <div className={`fixed top-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl transition-all duration-300 ${
          banner.type === "success" 
            ? "bg-emerald-950/90 border-emerald-500/30 text-emerald-300" 
            : "bg-rose-950/90 border-rose-500/30 text-rose-300"
        }`}>
          {banner.type === "success" ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <AlertTriangle className="w-5 h-5 text-rose-400" />}
          <span className="text-xs font-semibold">{banner.text}</span>
        </div>
      )}

      {/* Header Bento Title */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between mb-6 gap-4 bg-slate-900/40 p-5 rounded-2xl border border-slate-800/80 backdrop-blur">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 bg-gradient-to-tr from-cyan-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/10">
            <Briefcase className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-white uppercase bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">VertexHire OS</h1>
              <span className="text-[10px] bg-indigo-500/10 text-indigo-400 font-mono font-bold px-2 py-0.5 rounded-full border border-indigo-500/20">V1.2 ENGINE</span>
            </div>
            <p className="text-xs text-slate-400 font-mono tracking-widest uppercase">AI-POWERED RECRUITMENT OPERATING SYSTEM / JOB INTELLIGENCE ENGINE</p>
          </div>
        </div>
        <div className="flex items-center gap-6 self-end md:self-auto">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-mono font-bold tracking-wider text-emerald-400">ENGINE ACTIVE</span>
          </div>
          <div className="hidden sm:block h-8 w-px bg-slate-800"></div>
          <div className="text-right text-[10px] font-mono text-slate-500 leading-tight">
            <div>HOST: CLOUD RUN</div>
            <div>LATENCY: <span className="text-indigo-400 font-bold">{latency}ms</span></div>
          </div>
          <button 
            id="btn-reset-db"
            onClick={handleResetDatabase}
            disabled={isResetting}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 transition-all text-xs font-mono font-bold text-slate-400 hover:text-white border border-slate-700/50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isResetting ? "animate-spin" : ""}`} />
            RESET SEEDS
          </button>
        </div>
      </header>

      {/* Main Grid Layout - The Bento Structure */}
      <div className="grid grid-cols-12 gap-5 items-stretch">
        
        {/* BENTO CARD 1: Live Discovery Stream & Feed (Spans 5 cols, 7 rows equivalent in viewport spacing) */}
        <div className="col-span-12 xl:col-span-5 bg-slate-900/35 border border-slate-800/80 rounded-2xl p-5 flex flex-col shadow-xl">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Compass className="w-4 h-4 text-cyan-400" />
                Discovered Postings Feed
              </h3>
              <p className="text-[10px] text-slate-500 mt-0.5">Automated normalization & quality scoring active</p>
            </div>
            <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 text-[10px] font-mono rounded border border-indigo-500/25">
              {jobs.length} JOBS PERSISTED
            </span>
          </div>

          {/* Search/Filter bar */}
          <div className="mb-4 relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-500">
              <Search className="w-3.5 h-3.5" />
            </span>
            <input 
              type="text" 
              placeholder="Filter by company, skill or title..." 
              className="w-full pl-9 pr-4 py-2 bg-slate-950/70 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder:text-slate-600 font-mono"
              onChange={(e) => {
                const query = e.target.value.toLowerCase();
                const filtered = jobs.filter(j => 
                  j.company.toLowerCase().includes(query) ||
                  j.title.toLowerCase().includes(query) ||
                  j.normalizedTitle.toLowerCase().includes(query) ||
                  j.skills.some(s => s.toLowerCase().includes(query))
                );
                // Simple reactive local view filtering
                if (query.length > 0) {
                  setJobs(filtered);
                } else {
                  fetchJobs();
                }
              }}
            />
          </div>

          {/* Job Postings Scrollable Stack */}
          <div className="space-y-3 overflow-y-auto max-h-[350px] pr-1 flex-grow scrollbar-thin scrollbar-thumb-slate-800">
            {jobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-600 text-center">
                <AlertTriangle className="w-10 h-10 mb-2 stroke-[1.5]" />
                <p className="text-xs">No jobs discovered in database.</p>
                <p className="text-[10px]">Execute a crawler below to discover listings.</p>
              </div>
            ) : (
              jobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                const isDuplicate = job.qualityScore < 50;

                return (
                  <div 
                    key={job.id}
                    id={`job-card-${job.id}`}
                    onClick={() => setSelectedJob(job)}
                    className={`group relative p-3.5 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col gap-2 ${
                      isSelected 
                        ? "bg-indigo-950/30 border-indigo-500/60 shadow-[0_0_15px_rgba(99,102,241,0.1)]" 
                        : "bg-slate-950/40 border-slate-800 hover:border-slate-700/80 hover:bg-slate-900/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex gap-3 items-center min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs uppercase ${
                          isSelected ? "bg-indigo-500/20 text-indigo-300" : "bg-slate-800/60 text-slate-400 group-hover:bg-slate-800"
                        }`}>
                          {job.company.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-white truncate group-hover:text-indigo-400 transition-colors">
                            {job.title}
                          </h4>
                          <p className="text-[10px] text-slate-400 font-mono truncate mt-0.5">
                            {job.company} · <span className="text-slate-500">{job.location}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded ${
                          job.qualityScore >= 80 
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                            : job.qualityScore >= 50
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                        }`}>
                          SCORE: {job.qualityScore}
                        </span>
                        <span className="text-[8px] text-slate-500 font-mono">
                          {job.workMode}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[8px] uppercase font-mono bg-slate-800/80 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700/40">
                        NORM: {job.normalizedTitle}
                      </span>
                      {job.skills.slice(0, 3).map((skill, i) => (
                        <span key={i} className="text-[8px] font-mono bg-indigo-950/20 text-indigo-300/80 px-1 rounded border border-indigo-800/20">
                          {skill}
                        </span>
                      ))}
                      {job.skills.length > 3 && (
                        <span className="text-[8px] text-slate-500 font-mono">+{job.skills.length - 3}</span>
                      )}
                    </div>

                    {/* Delete capability */}
                    <button
                      id={`delete-btn-${job.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteJob(job.id);
                      }}
                      className="absolute bottom-2 right-2 p-1 rounded bg-slate-900/80 hover:bg-rose-950 text-slate-500 hover:text-rose-400 border border-slate-800 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Reject Position"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-800/80 flex justify-between items-center text-[10px] font-mono text-slate-500">
            <span>DEDUPLICATED CAPACITY: 12.4K</span>
            <span className="text-indigo-400 font-bold uppercase">System Auto-Pruned</span>
          </div>
        </div>

        {/* BENTO CARD 2: Crawler Management Hub & Job Inbound Scraper */}
        <div className="col-span-12 xl:col-span-7 bg-slate-900/35 border border-slate-800/80 rounded-2xl p-5 flex flex-col shadow-xl">
          <div className="flex border-b border-slate-800 pb-3 mb-4 gap-4 overflow-x-auto">
            <button
              id="tab-btn-operations"
              onClick={() => setActiveTab("operations")}
              className={`pb-1 text-xs font-black tracking-widest uppercase transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "operations" 
                  ? "text-cyan-400 border-b border-cyan-400" 
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Operations Console
            </button>
            <button
              id="tab-btn-exceptions"
              onClick={() => setActiveTab("exceptions")}
              className={`pb-1 text-xs font-black tracking-widest uppercase transition-all flex items-center gap-1.5 shrink-0 relative ${
                activeTab === "exceptions" 
                  ? "text-rose-400 border-b border-rose-400" 
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Exceptions Queue
              {jobs.filter(j => j.status === "review").length > 0 && (
                <span className="absolute -top-1.5 -right-2 w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
              )}
            </button>
            <button
              id="tab-btn-matching"
              onClick={() => setActiveTab("matching")}
              className={`pb-1 text-xs font-black tracking-widest uppercase transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "matching" 
                  ? "text-indigo-400 border-b border-indigo-400" 
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Talent Matcher
            </button>
            <button
              id="tab-btn-pipeline"
              onClick={() => setActiveTab("pipeline")}
              className={`pb-1 text-xs font-black tracking-widest uppercase transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "pipeline" 
                  ? "text-slate-400 hover:text-slate-300" 
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Manual Paste & Parse
            </button>
            <button
              id="tab-btn-discovery"
              onClick={() => setActiveTab("discovery")}
              className={`pb-1 text-xs font-black tracking-widest uppercase transition-all flex items-center gap-1.5 shrink-0 ${
                activeTab === "discovery" 
                  ? "text-cyan-400 border-b border-cyan-400" 
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Discovery Network
            </button>
          </div>

          {/* TAB 1: OPERATIONS CONSOLE */}
          {activeTab === "operations" && (
            <div className="flex-grow flex flex-col gap-5 justify-between">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Automation Scheduler Controller */}
                <div className="bg-slate-950/50 p-4 border border-slate-800 rounded-xl flex flex-col justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      Automated Discovery Scheduler
                    </h4>
                    <p className="text-[10px] text-slate-500 mb-3.5">
                      Orchestrates periodic crawling targets, content normalizations, and candidate pre-matching.
                    </p>

                    <div className="space-y-2 text-xs font-mono mb-4">
                      <div className="flex justify-between border-b border-slate-900 pb-1">
                        <span className="text-slate-500">Cron Status:</span>
                        <span className={`font-bold ${scheduler?.status === "active" ? "text-emerald-400" : "text-amber-400"}`}>
                          {scheduler?.status?.toUpperCase() || "ACTIVE"}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-slate-900 pb-1">
                        <span className="text-slate-500">Frequency:</span>
                        <span className="text-white font-bold">{(scheduler?.frequency || "hourly").toUpperCase()}</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-900 pb-1">
                        <span className="text-slate-500">Last Synced:</span>
                        <span className="text-slate-300">
                          {scheduler?.lastRunAt ? new Date(scheduler.lastRunAt).toLocaleTimeString() : "Never"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Next Planned Run:</span>
                        <span className="text-indigo-400">
                          {scheduler?.nextRunAt ? new Date(scheduler.nextRunAt).toLocaleTimeString() : "Pending"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleUpdateScheduler("hourly", scheduler?.status || "active")}
                        className={`flex-1 py-1 px-2 text-[10px] font-mono font-bold rounded border ${
                          scheduler?.frequency === "hourly" 
                            ? "bg-cyan-500/10 border-cyan-400 text-cyan-400" 
                            : "bg-slate-950 border-slate-800 text-slate-500"
                        }`}
                      >
                        HOURLY
                      </button>
                      <button
                        onClick={() => handleUpdateScheduler("daily", scheduler?.status || "active")}
                        className={`flex-1 py-1 px-2 text-[10px] font-mono font-bold rounded border ${
                          scheduler?.frequency === "daily" 
                            ? "bg-cyan-500/10 border-cyan-400 text-cyan-400" 
                            : "bg-slate-950 border-slate-800 text-slate-500"
                        }`}
                      >
                        DAILY
                      </button>
                    </div>

                    <button
                      onClick={() => handleUpdateScheduler(scheduler?.frequency || "hourly", scheduler?.status === "active" ? "paused" : "active")}
                      className={`w-full py-1.5 rounded-lg font-mono font-bold text-[10px] border ${
                        scheduler?.status === "active"
                          ? "bg-rose-950/20 border-rose-500/30 text-rose-400 hover:bg-rose-950/45"
                          : "bg-emerald-950/20 border-emerald-500/30 text-emerald-400 hover:bg-emerald-950/45"
                      }`}
                    >
                      {scheduler?.status === "active" ? "PAUSE HARVESTER CRON" : "RESUME HARVESTER CRON"}
                    </button>
                  </div>
                </div>

                {/* Operations Queue diagnostics */}
                <div className="bg-slate-950/50 p-4 border border-slate-800 rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Terminal className="w-4 h-4 text-indigo-400" />
                        Ops Background Queue
                      </h4>
                      <span className="px-1.5 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[8px] font-mono rounded">
                        {queue.filter(q => q.status === "pending").length} PENDING
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 mb-3">
                      List of pending crawl jobs, normalization processing, and AI enrichment tasks.
                    </p>

                    <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1 mb-3 scrollbar-thin">
                      {queue.length === 0 ? (
                        <div className="text-[10px] text-slate-600 font-mono italic text-center py-6">
                          Queue empty. Scheduler will enqueue crawlers.
                        </div>
                      ) : (
                        queue.slice().reverse().map(item => (
                          <div key={item.id} className="flex justify-between items-center text-[10px] font-mono bg-slate-900/40 px-2 py-1 rounded border border-slate-900">
                            <span className="text-slate-400 truncate max-w-[140px]">
                              {item.type.toUpperCase()} · <span className="text-slate-500">{item.id}</span>
                            </span>
                            <span className={`font-bold ${
                              item.status === "completed" ? "text-emerald-400" :
                              item.status === "processing" ? "text-amber-400 animate-pulse" :
                              item.status === "failed" ? "text-rose-400" : "text-slate-500"
                            }`}>
                              {item.status.toUpperCase()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 text-[10px] font-mono">
                    <button
                      onClick={handleProcessQueue}
                      disabled={isProcessingQueue || queue.filter(q => q.status === "pending").length === 0}
                      className="flex-1 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-center uppercase tracking-wider disabled:opacity-40"
                    >
                      {isProcessingQueue ? "PROCESSING..." : "RUN QUEUE BATCH"}
                    </button>
                    <button
                      onClick={handleClearQueue}
                      className="py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white font-bold uppercase tracking-wider"
                    >
                      CLEAR
                    </button>
                  </div>
                </div>
              </div>

              {/* Crawler Targets list */}
              <div className="mt-2">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Configured Connector Target Portals</h4>
                    <p className="text-[10px] text-slate-500">Autonomous scraping targets scheduled for active crawlers.</p>
                  </div>
                  <button 
                    onClick={() => setShowAddCrawlerModal(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] uppercase font-bold font-mono transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Target
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-44 overflow-y-auto pr-1">
                  {crawlers.map((cr) => {
                    const isCrawling = isCrawlingId === cr.id;
                    return (
                      <div key={cr.id} className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col justify-between gap-2.5 hover:border-slate-700 transition-colors">
                        <div className="flex justify-between items-start">
                          <div>
                            <h5 className="text-xs font-bold text-white">{cr.companyName}</h5>
                            <a 
                              href={cr.targetUrl} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className="text-[9px] text-indigo-400 font-mono hover:underline flex items-center gap-1 mt-0.5"
                            >
                              {cr.targetUrl.replace("https://", "")} <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                          <span className={`px-1.5 py-0.5 text-[8px] font-mono font-bold rounded ${
                            cr.status === "Success" 
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                              : cr.status === "Running"
                              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20 animate-pulse"
                              : "bg-slate-800 text-slate-400"
                          }`}>
                            {cr.status}
                          </span>
                        </div>

                        <div className="flex justify-between items-center text-[10px] font-mono text-slate-400">
                          <span>Discovered: <span className="text-white font-bold">{cr.jobsDiscovered}</span></span>
                          <span className="text-[9px] text-slate-500">
                            {cr.lastCrawledAt ? new Date(cr.lastCrawledAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : "Never"}
                          </span>
                        </div>

                        <button
                          onClick={() => handleRunCrawler(cr.id)}
                          disabled={isCrawling || isCrawlingId !== null}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 hover:text-white transition-all text-xs font-mono font-bold text-slate-300 uppercase flex items-center justify-center gap-1.5 disabled:opacity-40"
                        >
                          <RefreshCw className={`w-3 h-3 ${isCrawling ? "animate-spin" : ""}`} />
                          {isCrawling ? "Crawling Site..." : "Trigger Crawler Run"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: REVIEW QUEUE & EXCEPTIONS */}
          {activeTab === "exceptions" && (
            <div className="flex-grow flex flex-col justify-between">
              <div>
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                    <AlertTriangle className="w-4.5 h-4.5 text-rose-400" />
                    Review Queue & Exceptions Console
                  </h4>
                  <p className="text-[10px] text-slate-500">
                    Surfaces job postings with anomalous properties, spam characteristics, or low-quality scores requiring human approval before publication.
                  </p>
                </div>

                <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                  {jobs.filter(j => j.status === "review").length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                      <CheckCircle className="w-12 h-12 mb-2 text-emerald-500 stroke-[1.2]" />
                      <p className="text-xs font-bold text-slate-300">Operations exceptions clean!</p>
                      <p className="text-[10px] text-slate-500 mt-1">All discovered crawler listings normalized and approved automatically.</p>
                    </div>
                  ) : (
                    jobs.filter(j => j.status === "review").map((job) => {
                      const reasons: string[] = [];
                      if (job.qualityScore < 75) reasons.push(`Low Score (${job.qualityScore}/100)`);
                      if (job.qualityMetrics.isSpam) reasons.push("Flagged Spam");
                      if (!job.qualityMetrics.hasSalary) reasons.push("Missing Salary Indicator");
                      if (!job.qualityMetrics.hasSkills) reasons.push("No mapped skills extracted");

                      return (
                        <div key={job.id} className="p-4 bg-slate-950/70 border border-slate-800 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 hover:border-slate-700 transition-colors">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 bg-rose-500/10 text-rose-400 text-[8px] font-mono rounded border border-rose-500/20">
                                EXCEPTION
                              </span>
                              <h5 className="text-xs font-black text-white truncate">{job.title}</h5>
                              <span className="text-[10px] text-slate-400 font-mono">at {job.company}</span>
                            </div>

                            <p className="text-[10px] text-slate-400 font-mono truncate mb-2">
                              Location: {job.location} | Normalized: <span className="text-indigo-400">{job.normalizedTitle}</span>
                            </p>

                            <div className="flex flex-wrap gap-1">
                              {reasons.map((re, i) => (
                                <span key={i} className="text-[8px] font-mono bg-slate-900 border border-slate-800 text-amber-400 px-1.5 py-0.5 rounded">
                                  {re}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex gap-2 self-stretch sm:self-auto shrink-0 justify-end text-[10px] font-mono">
                            <button
                              onClick={() => handleApproveJob(job.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-wider"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => setEditingJob(job)}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold uppercase tracking-wider"
                            >
                              Modify
                            </button>
                            <button
                              onClick={() => handleDeleteJob(job.id)}
                              className="px-2 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900 text-rose-400 hover:text-white font-bold"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Edit job modal overlay */}
              {editingJob && (
                <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                  <form onSubmit={handleSaveJobDetails} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 w-full max-w-lg shadow-2xl space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                      <h4 className="text-xs font-black uppercase tracking-widest text-white">Modify Exception Listing Details</h4>
                      <button type="button" onClick={() => setEditingJob(null)} className="text-slate-500 hover:text-white text-xs">✕</button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Extracted Job Title</label>
                        <input
                          type="text"
                          required
                          value={editingJob.title}
                          onChange={(e) => setEditingJob({ ...editingJob, title: e.target.value })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Normalized Industry Taxonomy</label>
                        <input
                          type="text"
                          required
                          value={editingJob.normalizedTitle}
                          onChange={(e) => setEditingJob({ ...editingJob, normalizedTitle: e.target.value })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Primary Work Location</label>
                        <input
                          type="text"
                          required
                          value={editingJob.location}
                          onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Disclosed Compensation / Salary</label>
                        <input
                          type="text"
                          required
                          value={editingJob.salary}
                          onChange={(e) => setEditingJob({ ...editingJob, salary: e.target.value })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Required Experience Level</label>
                        <input
                          type="text"
                          required
                          value={editingJob.experience}
                          onChange={(e) => setEditingJob({ ...editingJob, experience: e.target.value })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Required Technical Skills (comma separated)</label>
                        <input
                          type="text"
                          required
                          value={editingJob.skills.join(", ")}
                          onChange={(e) => setEditingJob({ ...editingJob, skills: e.target.value.split(",").map(s => s.trim()) })}
                          className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 text-xs font-mono pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingJob(null)}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold uppercase tracking-wider"
                      >
                        Save Modifications
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Resume / Job Alignment Matcher */}
          {activeTab === "matching" && (
            <div className="flex-grow flex flex-col justify-between">
              <div>
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                    <Sparkles className="w-4.5 h-4.5 text-indigo-400" />
                    AI Resume-to-Job Matching Engine
                  </h4>
                  <p className="text-[10px] text-slate-500">
                    Align parsed candidate resumes against active job listings. Calculates cosine similarity plus raw strength & gap index via Gemini 3.5.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  {/* Candidate Selection */}
                  <div className="bg-slate-950/60 p-3.5 border border-slate-800 rounded-xl">
                    <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Target Candidate Profile</label>
                    <select 
                      value={selectedCandidateId}
                      onChange={(e) => setSelectedCandidateId(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none"
                    >
                      {candidates.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.targetRole})</option>
                      ))}
                    </select>

                    {currentCandidate && (
                      <div className="mt-3 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-mono text-[10px]">Email:</span>
                          <span className="text-slate-300 font-mono">{currentCandidate.email}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-mono text-[10px]">Role:</span>
                          <span className="text-slate-300">{currentCandidate.targetRole}</span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {currentCandidate.skills.map((s, i) => (
                            <span key={i} className="text-[9px] font-mono bg-slate-900 text-slate-400 px-1.5 rounded">
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Selected Job Meta */}
                  <div className="bg-slate-950/60 p-3.5 border border-slate-800 rounded-xl flex flex-col justify-between">
                    <div>
                      <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Selected Job Posting</label>
                      {selectedJob ? (
                        <div>
                          <h5 className="text-xs font-bold text-white truncate">{selectedJob.title}</h5>
                          <p className="text-[10px] text-indigo-400 font-mono">{selectedJob.company} · {selectedJob.location}</p>
                          <p className="text-[10px] text-slate-500 line-clamp-3 mt-1 text-justify font-sans">
                            {selectedJob.description}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-600 italic">Select a job from the Discovered Postings feed on the left</p>
                      )}
                    </div>
                  </div>
                </div>

                <button 
                  id="btn-trigger-match"
                  onClick={handleRunMatch}
                  disabled={isMatching || !selectedJob || !selectedCandidateId}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isMatching ? (
                    <>
                      <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                      Analyzing Resume Similarity Coefficients...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Run Semantic Match Alignment
                    </>
                  )}
                </button>
              </div>

              {/* Match Result Display */}
              {activeMatch && (
                <div className="mt-4 bg-slate-950/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-800/80">
                    <span className="text-[10px] font-mono text-indigo-400 font-bold uppercase">Resume Match Analysis v1.2</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500 font-mono">ALIGNMENT COEFF:</span>
                      <span className={`text-sm font-bold font-mono px-2 py-0.5 rounded ${
                        activeMatch.score >= 80 ? "bg-emerald-500/10 text-emerald-400" : "bg-indigo-500/10 text-indigo-400"
                      }`}>{activeMatch.score}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div>
                      <h6 className="text-[10px] font-mono text-emerald-400 uppercase font-bold mb-1.5 flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5" /> Core Strengths
                      </h6>
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {activeMatch.strengths.slice(0, 3).map((st, i) => (
                          <li key={i}>{st}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h6 className="text-[10px] font-mono text-amber-400 uppercase font-bold mb-1.5 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> Capability Gaps
                      </h6>
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {activeMatch.gaps.slice(0, 3).map((gp, i) => (
                          <li key={i}>{gp}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="bg-slate-900/40 p-2.5 rounded border border-slate-800/80">
                    <span className="text-[9px] font-mono text-slate-500 uppercase block mb-1">Recruitment Advisory Recommendation</span>
                    <p className="text-[11px] leading-relaxed text-slate-300 font-mono italic">"{activeMatch.recommendation}"</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: MANUAL PASTE & INGEST (SECONDARY UTILITY) */}
          {activeTab === "pipeline" && (
            <div className="flex-grow flex flex-col justify-between">
              <div>
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    AI-Powered Structured Field Extractor (Secondary Utility)
                  </h4>
                  <p className="text-[10px] text-slate-500">
                    Manually paste a career page description for dynamic processing and custom taxonomic overrides.
                  </p>
                </div>

                <form onSubmit={handleManualIngestion} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Company Brand Name</label>
                      <input 
                        type="text" 
                        required
                        placeholder="e.g. Stripe" 
                        value={manualCompanyName}
                        onChange={(e) => setManualCompanyName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Source Link / Career URL</label>
                      <input 
                        type="url" 
                        required
                        placeholder="https://stripe.com/jobs/designer" 
                        value={manualJobUrl}
                        onChange={(e) => setManualJobUrl(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Raw Copied Posting HTML or Text</label>
                    <textarea 
                      rows={4}
                      required
                      placeholder="Paste unstructured description with skills, salary indicators, location info etc..." 
                      value={manualRawText}
                      onChange={(e) => setManualRawText(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 font-mono h-24 resize-none"
                    />
                  </div>
                  <button 
                    id="submit-ingest"
                    type="submit"
                    disabled={isIngesting}
                    className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-bold text-xs uppercase tracking-wider hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {isIngesting ? "Analyzing via Gemini AI Model..." : "Extract, Normalize & Load Job"}
                  </button>
                </form>

                {ingestionResult && (
                  <div className="mt-3 bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase">Pipeline Analysis Result</span>
                      <span className={`px-2 py-0.5 text-[8px] font-mono uppercase font-bold rounded ${
                        ingestionResult.status === "success" 
                          ? "bg-emerald-500/15 text-emerald-400" 
                          : "bg-amber-500/15 text-amber-400"
                      }`}>
                        {ingestionResult.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 font-mono">{ingestionResult.message}</p>
                  </div>
                )}
              </div>

              {/* Normalization Title Sandbox */}
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="flex justify-between items-center mb-2">
                  <h5 className="text-[10px] font-mono font-bold text-slate-400 uppercase">Interactive Taxonomy Normalization Sandbox</h5>
                  <span className="text-[9px] font-mono text-slate-500">CONFIDENCE THRESHOLD: 98.1%</span>
                </div>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Enter chaotic title, e.g. 'Lead Cloud Growth Hack Architect v4'" 
                    value={sandboxTitle}
                    onChange={(e) => setSandboxTitle(e.target.value)}
                    className="flex-grow px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                  <button 
                    id="btn-sandbox-normalize"
                    onClick={handleNormalizeSandbox}
                    disabled={isNormalizing || !sandboxTitle}
                    className="px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg uppercase tracking-wider font-mono disabled:opacity-50"
                  >
                    {isNormalizing ? "..." : "Normalize"}
                  </button>
                </div>
                {sandboxResult && (
                  <div className="mt-2 text-xs bg-slate-950/40 p-2 border border-slate-800/80 rounded flex justify-between font-mono">
                    <span className="text-slate-500">TAXONOMY ALIGNMENT:</span>
                    <span className="text-emerald-400 font-bold">"{sandboxResult}"</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: VERTEX DISCOVERY NETWORK & SYSTEMS COGNITION */}
          {activeTab === "discovery" && (
            <div className="flex-grow flex flex-col gap-6">
              
              {/* Top Sub-Navigation for Discovery Hub */}
              <div className="flex flex-col gap-4">
                <div className="flex justify-between items-center bg-slate-950/40 p-3 rounded-xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-cyan-400" />
                    <div>
                      <h4 className="text-xs font-black text-white uppercase tracking-wider">Hiring Intelligence Network Dashboard</h4>
                      <p className="text-[10px] text-slate-500 font-mono">Autonomous API connectors and deep company signal scrapers active</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setDiscoveryCopilotRole("executive")}
                      className={`px-2.5 py-1 text-[9px] font-mono font-bold rounded uppercase border tracking-wider transition-all ${
                        discoveryCopilotRole === "executive"
                          ? "bg-indigo-500/10 border-indigo-500/40 text-indigo-400"
                          : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400"
                      }`}
                    >
                      Executive Systems
                    </button>
                    <button
                      onClick={() => setDiscoveryCopilotRole("recruiter")}
                      className={`px-2.5 py-1 text-[9px] font-mono font-bold rounded uppercase border tracking-wider transition-all ${
                        discoveryCopilotRole === "recruiter"
                          ? "bg-cyan-500/10 border-cyan-400/40 text-cyan-400"
                          : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400"
                      }`}
                    >
                      Employer Insights
                    </button>
                    <button
                      onClick={() => setDiscoveryCopilotRole("candidate")}
                      className={`px-2.5 py-1 text-[9px] font-mono font-bold rounded uppercase border tracking-wider transition-all ${
                        discoveryCopilotRole === "candidate"
                          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
                          : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400"
                      }`}
                    >
                      Candidate Career
                    </button>
                  </div>
                </div>
              </div>

              {/* Subview 1: Connectors Registry */}
              <div className="bg-slate-950/30 border border-slate-800 p-4 rounded-xl">
                <div className="flex justify-between items-center mb-3">
                  <h5 className="text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> API Connectors & Harvesting Agents ({connectors.length})
                  </h5>
                  <span className="text-[9px] font-mono text-slate-500 uppercase">Status: <span className="text-emerald-400 font-bold">Listening</span></span>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[220px] overflow-y-auto pr-1">
                  {connectors.map((conn) => (
                    <div key={conn.id} className="p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl flex justify-between items-start hover:border-slate-700 transition-colors">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`w-2 h-2 rounded-full ${conn.health === "healthy" ? "bg-emerald-500" : "bg-rose-500"}`}></span>
                          <h6 className="text-xs font-black text-white truncate">{conn.name}</h6>
                        </div>
                        <p className="text-[9px] text-slate-500 font-mono truncate">Type: {conn.type} · Latency: <span className="text-indigo-400">{conn.latency}ms</span></p>
                        
                        <div className="mt-2 flex items-center gap-2 text-[8px] font-mono">
                          <span className="bg-slate-900 text-slate-400 px-1 py-0.5 rounded border border-slate-800">CRAWLED: {conn.statistics.crawledCount}</span>
                          <span className="bg-slate-900 text-slate-400 px-1 py-0.5 rounded border border-slate-800">DUP: {conn.statistics.duplicateCount}</span>
                          <span className="bg-slate-900 text-emerald-400 px-1 py-0.5 rounded border border-slate-800">NORMALIZED: {conn.statistics.normalizedCount}</span>
                        </div>
                      </div>
                      
                      <button 
                        onClick={async () => {
                          showBanner(`Triggered crawling agent for ${conn.name}...`);
                          try {
                            const res = await fetch(`/api/crawlers/run`, { method: "POST" });
                            const d = await res.json();
                            showBanner(`Crawled ${d.discoveredCount} roles!`);
                            fetchData();
                          } catch (e) {
                            showBanner("Simulation started background crawl.");
                          }
                        }}
                        className="p-1 px-2 rounded bg-slate-900 hover:bg-slate-850 border border-slate-800 text-[9px] font-mono font-bold text-slate-400 hover:text-white"
                      >
                        RUN
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Subview 2: Company Intelligence Hub */}
              <div className="bg-slate-950/30 border border-slate-800 p-4 rounded-xl">
                <div className="flex justify-between items-center mb-3 gap-4">
                  <h5 className="text-[10px] font-mono font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 shrink-0">
                    <Building2 className="w-3.5 h-3.5 text-indigo-400" /> Company Signals Intelligence Registry
                  </h5>
                  <input
                    type="text"
                    placeholder="Search company signals..."
                    value={companyQuery}
                    onChange={(e) => setCompanyQuery(e.target.value)}
                    className="flex-grow max-w-[200px] px-2 py-0.5 bg-slate-950/80 border border-slate-800 rounded text-[10px] text-slate-300 focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[220px] overflow-y-auto pr-1">
                  {companyIntel
                    .filter(c => c.name.toLowerCase().includes(companyQuery.toLowerCase()) || c.industry.toLowerCase().includes(companyQuery.toLowerCase()))
                    .map((co) => (
                      <div key={co.id} className="p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl hover:border-slate-700 transition-colors text-xs font-mono">
                        <div className="flex justify-between items-center mb-1">
                          <h6 className="text-xs font-black text-white">{co.name}</h6>
                          <span className={`px-1 rounded text-[8px] font-bold ${
                            co.hiringVelocity === "Surging" 
                              ? "bg-emerald-500/10 text-emerald-400" 
                              : co.hiringVelocity === "Steady"
                              ? "bg-indigo-500/10 text-indigo-400"
                              : "bg-amber-500/10 text-amber-400"
                          }`}>
                            {co.hiringVelocity.toUpperCase()} SPEED
                          </span>
                        </div>
                        <p className="text-[9px] text-slate-400 mb-2">{co.industry} · {co.headquarters}</p>
                        
                        <div className="text-[9px] text-slate-500 space-y-0.5">
                          <div><span className="text-indigo-400">Tech Stack:</span> {co.techStack.join(", ")}</div>
                          <div><span className="text-indigo-400">Avg Comp:</span> {co.avgSalaryRange}</div>
                          <div><span className="text-indigo-400">Strategic Signal:</span> {co.expansionPlans}</div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Subview 3: Interactive Copilots */}
              <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-xl">
                {discoveryCopilotRole === "executive" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-slate-900 pb-2">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      <h5 className="text-xs font-black text-white uppercase tracking-wider">Executive Systems Intelligence Copilot</h5>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal font-mono">
                      Real-time cognitive orchestration running. Active crawlers are scanning greenhouse metadata structures. Estimated monthly pipeline cost: <span className="text-cyan-400 font-bold">$12.40 USD</span> (Gemini-Flash 2.0 and Embeddings cost models).
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-900 text-center">
                        <div className="text-[8px] text-slate-500 uppercase">Gemini Token Latency</div>
                        <div className="text-sm font-black text-white mt-0.5">450ms/T</div>
                      </div>
                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-900 text-center">
                        <div className="text-[8px] text-slate-500 uppercase">Deduplication Rate</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">92.4%</div>
                      </div>
                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-900 text-center">
                        <div className="text-[8px] text-slate-500 uppercase">Connection Pools</div>
                        <div className="text-sm font-black text-indigo-400 mt-0.5">4/10</div>
                      </div>
                      <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-900 text-center">
                        <div className="text-[8px] text-slate-500 uppercase">Pipeline Uptime</div>
                        <div className="text-sm font-black text-emerald-400 mt-0.5">99.98%</div>
                      </div>
                    </div>
                  </div>
                )}

                {discoveryCopilotRole === "recruiter" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-slate-900 pb-2">
                      <User className="w-4 h-4 text-cyan-400" />
                      <h5 className="text-xs font-black text-white uppercase tracking-wider">Recruiter Strategic Sourcing Copilot</h5>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal font-mono">
                      Company hiring signals indicate high velocity expansions inside <span className="text-cyan-400">Generative AI Scaffolding</span> and <span className="text-indigo-400">Serverless Architectures</span>.
                    </p>
                    <div className="space-y-1.5 text-[10px] font-mono text-slate-300">
                      <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                        <span>Stripe is surging engineering hires with average salaries of $145K - $185K.</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                        <span>TypeScript and React remain the highest volume developer credentials required across Ashby pipelines.</span>
                      </div>
                    </div>
                  </div>
                )}

                {discoveryCopilotRole === "candidate" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-slate-900 pb-2">
                      <Sparkles className="w-4 h-4 text-emerald-400" />
                      <h5 className="text-xs font-black text-white uppercase tracking-wider">Candidate Career Navigation Agent</h5>
                    </div>
                    <div className="p-3 bg-slate-950 rounded-lg border border-slate-900 text-xs font-mono space-y-2">
                      <div className="text-emerald-400 font-bold text-[10px] uppercase">Custom Adaptive Career Guidance:</div>
                      <p className="text-[10px] text-slate-400 leading-normal">
                        Based on modern company signals and job postings discovered, candidate profiles are missing core <span className="text-indigo-400 font-bold">Tailwind CSS v4</span> and <span className="text-indigo-400 font-bold">Zustand State Engines</span> expertise.
                      </p>
                      <div className="pt-2 border-t border-slate-900 text-[10px] space-y-1">
                        <div><strong className="text-slate-200">Recommended Reading:</strong> "Design Systems at Scale" & Official React 19 documentation.</div>
                        <div><strong className="text-slate-200">Suggested Certification:</strong> AWS Certified Developer Associate to align with Stripe backend signals.</div>
                        <div><strong className="text-slate-200">Interview prep drill:</strong> "How would you handle asynchronous state hydration over server boundaries using React Server Components?"</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* Add Crawler Modal/Form */}
          {showAddCrawlerModal && (
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 w-full max-w-md shadow-2xl">
                <h4 className="text-xs font-black uppercase tracking-widest text-white mb-3">Configure Career Target Portal</h4>
                <form onSubmit={handleAddCrawler} className="space-y-3">
                  <div>
                    <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Company / Source Name</label>
                    <input 
                      type="text" 
                      required
                      placeholder="e.g. Stripe" 
                      value={newCrawlerCompany}
                      onChange={(e) => setNewCrawlerCompany(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-mono text-slate-500 uppercase mb-1">Target Portal Career URL</label>
                    <input 
                      type="url" 
                      required
                      placeholder="https://stripe.com/jobs" 
                      value={newCrawlerUrl}
                      onChange={(e) => setNewCrawlerUrl(e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-3">
                    <button 
                      type="button" 
                      onClick={() => setShowAddCrawlerModal(false)}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-xs font-bold uppercase tracking-wider"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider"
                    >
                      Save Target
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* BENTO CARD 3: Database & Storage Engine Diagnostics */}
        <div className="col-span-12 md:col-span-4 bg-slate-900/35 border border-slate-800/80 rounded-2xl p-5 flex flex-col justify-between shadow-xl">
          <div>
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3.5 flex items-center gap-1.5">
              <DbIcon className="w-4 h-4 text-emerald-400" />
              Storage Engine Status
            </h3>
            <div className="space-y-2.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-mono">SQLite System</span>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/15">CONNECTED</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-mono">Local DB Cache</span>
                <span className="text-[10px] font-mono text-slate-400 font-bold">db.json (persistent)</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400 font-mono">Embeddings Dim</span>
                <span className="text-[10px] font-mono text-indigo-400">768/1536 Float</span>
              </div>
            </div>
          </div>

          {/* Mini dynamic sparkline/bar graph representing throughput */}
          <div className="mt-4">
            <span className="text-[8px] font-mono text-slate-500 uppercase tracking-widest">INGESTION TIMELINE COEFF</span>
            <div className="flex gap-1 h-10 items-end mt-2">
              <div className="flex-1 bg-slate-800 h-2 rounded-sm transition-all duration-300"></div>
              <div className="flex-1 bg-slate-800 h-4 rounded-sm transition-all duration-300"></div>
              <div className="flex-1 bg-slate-800 h-6 rounded-sm transition-all duration-300"></div>
              <div className="flex-1 bg-indigo-500/80 h-9 rounded-sm shadow-[0_0_8px_rgba(99,102,241,0.2)] transition-all duration-300"></div>
              <div className="flex-1 bg-slate-800 h-5 rounded-sm transition-all duration-300"></div>
              <div className="flex-1 bg-emerald-500/80 h-8 rounded-sm shadow-[0_0_8px_rgba(16,185,129,0.2)] transition-all duration-300"></div>
              <div className="flex-1 bg-slate-800 h-3 rounded-sm transition-all duration-300"></div>
            </div>
          </div>
        </div>

        {/* BENTO CARD 4: Embedding Space & Vector Visualizer */}
        <div className="col-span-12 md:col-span-4 bg-slate-900/35 border border-slate-800/80 rounded-2xl p-5 flex flex-col justify-between shadow-xl">
          <div>
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-2.5 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-cyan-400" />
              Embedding Visualizer
            </h3>
            <div className="relative h-24 bg-slate-950/80 rounded-xl border border-slate-800/80 overflow-hidden mt-2">
              {/* Nodes inside a coordinate grid */}
              <div className="absolute top-4 left-6 w-2 h-2 bg-indigo-500 rounded-full animate-ping opacity-50"></div>
              <div className="absolute top-4 left-6 w-1.5 h-1.5 bg-indigo-500 rounded-full"></div>
              
              <div className="absolute top-12 left-28 w-2 h-2 bg-emerald-500 rounded-full animate-ping opacity-50"></div>
              <div className="absolute top-12 left-28 w-1.5 h-1.5 bg-emerald-500 rounded-full"></div>
              
              <div className="absolute top-8 left-16 w-1.5 h-1.5 bg-cyan-400 rounded-full"></div>
              <div className="absolute top-16 left-40 w-1.5 h-1.5 bg-slate-700 rounded-full"></div>
              <div className="absolute top-18 left-10 w-1.5 h-1.5 bg-indigo-400 rounded-full"></div>
              <div className="absolute top-5 left-44 w-1.5 h-1.5 bg-rose-500 rounded-full"></div>

              {/* Connecting similarity coordinate line */}
              <div className="absolute top-[32px] left-[32px] w-[90px] h-px bg-slate-800/60 transform rotate-25"></div>
              <span className="absolute bottom-1 right-2 text-[8px] font-mono text-slate-600 bg-slate-900 px-1 rounded">VECTOR-SPACE Projection</span>
            </div>
          </div>
          <div className="mt-3 text-[10px] font-mono text-slate-500 flex justify-between items-center">
            <span>ALGORITHM: GEMINI-EMBEDDING-2</span>
            <span className="text-indigo-400 font-bold">COSINE COEFF</span>
          </div>
        </div>

        {/* BENTO CARD 5: System Metrics Summary Banner */}
        <div className="col-span-12 md:col-span-4 bg-gradient-to-br from-indigo-750 via-indigo-900 to-slate-950 rounded-2xl p-5 text-white flex flex-col justify-between shadow-xl border border-indigo-500/20">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase text-indigo-300 tracking-widest mb-1">Architect's Engine Insight</div>
            <div className="text-3xl font-black tracking-tight mb-2">94.2%</div>
            <p className="text-[11px] leading-relaxed text-slate-300 font-mono">
              Matching efficacy improved by 12% following implementation of Gemini 3.5 structured normalization schemas. Duplicate postings auto-filtered.
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-[9px] font-mono text-indigo-300">PLATFORM: NODE/REACT/VITE</span>
            <span className="px-2.5 py-1 bg-white text-indigo-950 rounded-lg text-[9px] font-black uppercase tracking-wider font-mono">
              VERIFIED DEPLOYED
            </span>
          </div>
        </div>

        {/* BENTO CARD 6: Global Processing Status Table (Spans 8 columns) */}
        <div className="col-span-12 lg:col-span-7 bg-slate-900/35 border border-slate-800/80 rounded-2xl p-5 flex flex-col justify-between shadow-xl">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-cyan-400" />
              Global Processing Diagnostics
            </h3>
            <div className="flex gap-4">
              <div className="text-[9px] font-mono text-slate-500 uppercase">API: <span className="text-emerald-400 font-bold">HEALTHY</span></div>
              <div className="text-[9px] font-mono text-slate-500 uppercase">Broker: <span className="text-indigo-400 font-bold">CLEAR</span></div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 py-3 flex-grow items-center">
            <div className="flex flex-col justify-center">
              <div className="text-2xl font-mono text-white font-black">{jobs.length}</div>
              <div className="text-[9px] font-mono text-slate-500 uppercase mt-1">Jobs Normalized</div>
            </div>
            <div className="flex flex-col justify-center border-l border-slate-800 pl-4">
              <div className="text-2xl font-mono text-white font-black">{totalDuplicates}</div>
              <div className="text-[9px] font-mono text-slate-500 uppercase mt-1">Duplicates Flagged</div>
            </div>
            <div className="flex flex-col justify-center border-l border-slate-800 pl-4">
              <div className="text-2xl font-mono text-emerald-400 font-black">98.1%</div>
              <div className="text-[9px] font-mono text-slate-500 uppercase mt-1">Engine Uptime</div>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-3 border-t border-slate-800/80">
            <div className="w-9 h-9 rounded bg-slate-950 flex items-center justify-center text-slate-500">
              <Terminal className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-[10px] text-slate-400 leading-normal italic font-mono">
              System architecture configured successfully. Cloud Run development target synced to VertexHire database channels.
            </div>
          </div>
        </div>

        {/* BENTO CARD 7: Real-time Audit & Log Stream Terminal (Spans 5 columns) */}
        <div className="col-span-12 lg:col-span-5 bg-slate-950 border border-slate-800/80 rounded-2xl p-5 flex flex-col shadow-xl">
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-xs font-black uppercase tracking-widest text-indigo-400 flex items-center gap-1.5">
              <Terminal className="w-4 h-4" />
              Live Diagnostics Tail
            </h3>
            <span className="text-[8px] text-slate-600 font-mono">REACTIVE STREAMING</span>
          </div>

          {/* Scrolling Terminal Code lines */}
          <div className="bg-slate-950 border border-slate-800/50 rounded-xl p-3 h-28 overflow-y-auto font-mono text-[9px] space-y-1.5 text-slate-300">
            {logs.map((log) => (
              <div key={log.id} className="flex gap-2">
                <span className="text-slate-600">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                <span className={`font-bold ${
                  log.level === "error" 
                    ? "text-rose-400" 
                    : log.level === "warning" 
                    ? "text-amber-400" 
                    : "text-emerald-400"
                }`}>
                  [{log.category}]
                </span>
                <span className="text-slate-400 truncate">{log.message}</span>
              </div>
            ))}
          </div>

          <div className="mt-2 text-[8px] font-mono text-slate-600 flex justify-between">
            <span>TAIL LIMIT: 100 LINES</span>
            <span>vertexhire.in</span>
          </div>
        </div>

      </div>

      {/* Footer */}
      <footer className="mt-8 border-t border-slate-800/50 pt-4 flex flex-col sm:flex-row justify-between items-center text-[10px] text-slate-500 font-mono gap-3">
        <div>VertexHire OS Job Intelligence Engine · Lead Architect Dashboard</div>
        <div className="flex gap-4">
          <a href="https://vertexhire.in" target="_blank" rel="noopener noreferrer" className="hover:text-indigo-400 transition-colors">vertexhire.in</a>
          <span>·</span>
          <span className="text-indigo-500">rodricksdsouza880@gmail.com</span>
        </div>
      </footer>
    </div>
  );
}
