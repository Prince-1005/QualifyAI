from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

ConfidenceLevel = Literal["Verified", "Inferred", "Not found"]
ClassificationType = Literal["B2B", "B2C", "Both", "Not found"]
ChannelType = Literal["web", "telegram"]


class EvidenceField(BaseModel):
    """Atomic fact paired with source URL and confidence tag."""

    value: str = Field(..., description="Extracted value or 'Not found'")
    source_url: str = Field(
        default="", description="Exact URL from retrieved search/scrape results"
    )
    confidence: ConfidenceLevel = Field(
        default="Not found",
        description="Verified (direct primary source), Inferred, or Not found",
    )


class DescribedEvidenceField(EvidenceField):
    """Evidence field paired with a brief 1-sentence explanation."""

    description: str = Field(
        default="",
        description="Concise 1-sentence explanation of this sector, category, or type.",
    )


class RepresentativeContact(BaseModel):
    """Publicly listed company representative or HR contact."""

    name: str = "Not found"
    designation: str = "Not found"
    mobile_number: str = "Not found"
    email_id: str = "Not found"
    source_url: str = ""
    confidence: ConfidenceLevel = "Not found"


class ClassificationResult(BaseModel):
    category: ClassificationType = "Not found"
    rationale: str = Field(
        default="",
        description="Clear 1-2 sentence explanation of why the company is B2B, B2C, or Both based on the retrieved evidence.",
    )
    evidence: list[EvidenceField] = Field(default_factory=list)


class DecisionMaker(BaseModel):
    name: str
    role: str
    source_url: str = ""
    confidence: ConfidenceLevel = "Not found"


class CompetitorInfo(BaseModel):
    name: str
    reason: str
    source_url: str = ""
    confidence: ConfidenceLevel = "Inferred"


class ObjectionResponse(BaseModel):
    objection: str
    suggested_response: str


class MeetingPrep(BaseModel):
    discovery_questions: list[str] = Field(default_factory=list, max_length=3)
    likely_objections: list[ObjectionResponse] = Field(default_factory=list, max_length=2)


class CompanyBrief(BaseModel):
    """Structured output returned by the LangGraph qualification agent."""

    company_name: str
    normalized_domain: str = ""
    classification: ClassificationResult
    summary: EvidenceField
    company_size: EvidenceField
    gst_number: EvidenceField = Field(
        default_factory=lambda: EvidenceField(value="Not found")
    )
    industry_sector: DescribedEvidenceField = Field(
        default_factory=lambda: DescribedEvidenceField(value="Not found")
    )
    industry_category: DescribedEvidenceField = Field(
        default_factory=lambda: DescribedEvidenceField(value="Not found")
    )
    industry_type: DescribedEvidenceField = Field(
        default_factory=lambda: DescribedEvidenceField(value="Not found")
    )
    locations: list[EvidenceField] = Field(default_factory=list)
    recent_news: list[EvidenceField] = Field(default_factory=list)
    competitors: list[CompetitorInfo] = Field(default_factory=list)
    decision_makers: list[DecisionMaker] = Field(default_factory=list)
    representatives_hr: list[RepresentativeContact] = Field(default_factory=list)
    meeting_prep: MeetingPrep
    interview_questions: list[str] = Field(default_factory=list, max_length=5)
    citation_audit_passed: bool = True
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# === API Request / Response Schemas ===


class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=2, max_length=80)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserPublic(BaseModel):
    id: str
    email: EmailStr
    name: str
    telegram_chat_id: str | None = None


class ResearchRequest(BaseModel):
    company: str = Field(min_length=2, max_length=100)
    country: str = Field(default="", max_length=60)
    force_refresh: bool = False


class HistoryRecordOut(BaseModel):
    id: str
    user_id: str
    company_name: str
    domain: str
    channel: ChannelType
    batch_id: str | None = None
    is_cached_hit: bool = False
    brief: CompanyBrief
    created_at: datetime
