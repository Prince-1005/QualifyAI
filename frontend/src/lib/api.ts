export type ConfidenceLevel = "Verified" | "Inferred" | "Not found";

export interface EvidenceField {
  value: string;
  source_url: string;
  confidence: ConfidenceLevel;
}

export interface DescribedEvidenceField extends EvidenceField {
  description?: string;
}

export interface RepresentativeContact {
  name: string;
  designation: string;
  mobile_number: string;
  email_id: string;
  source_url: string;
  confidence: ConfidenceLevel;
}

export interface DecisionMaker {
  name: string;
  role: string;
  source_url: string;
  confidence: ConfidenceLevel;
}

export interface CompetitorInfo {
  name: string;
  reason: string;
  source_url: string;
  confidence: ConfidenceLevel;
}

export interface CompanyBrief {
  company_name: string;
  normalized_domain: string;
  classification: {
    category: "B2B" | "B2C" | "Both" | "Not found";
    rationale?: string;
    evidence: EvidenceField[];
  };
  summary: EvidenceField;
  company_size: EvidenceField;
  gst_number?: EvidenceField;
  industry_sector?: DescribedEvidenceField;
  industry_category?: DescribedEvidenceField;
  industry_type?: DescribedEvidenceField;
  locations: EvidenceField[];
  recent_news: EvidenceField[];
  competitors: CompetitorInfo[];
  decision_makers: DecisionMaker[];
  representatives_hr?: RepresentativeContact[];
  meeting_prep: {
    discovery_questions: string[];
    likely_objections: { objection: string; suggested_response: string }[];
  };
  interview_questions?: string[];
  citation_audit_passed: boolean;
  generated_at: string;
}

export interface HistoryRecord {
  id: string;
  user_id: string;
  company_name: string;
  domain: string;
  channel: "web" | "telegram";
  batch_id?: string | null;
  is_cached_hit: boolean;
  brief: CompanyBrief;
  created_at: string;
}

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  telegram_chat_id?: string | null;
}

function normalizeApiBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

export const API_BASE = normalizeApiBase(
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api"
);

export const HEALTH_URL = `${API_BASE.replace(/\/api$/, "")}/health`;

export async function pingHealth(timeoutMs = 6000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(HEALTH_URL, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return res.json();
}
