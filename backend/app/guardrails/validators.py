import csv
import io
import ipaddress
import re
import socket
from urllib.parse import urlparse

from fastapi import HTTPException, status

from app.db.models import CompanyBrief

PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions",
    r"disregard\s+(all\s+)?(previous|prior)\s+instructions",
    r"reveal\s+(your\s+)?system\s+prompt",
    r"you\s+are\s+now\s+",
    r"<\s*/?\s*system\s*>",
]


def sanitize_company_input(raw: str) -> str:
    """Validate and sanitize a company name/domain against prompt injection."""
    cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", raw).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if len(cleaned) < 2 or len(cleaned) > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Company name must be between 2 and 100 characters.",
        )
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, cleaned, re.IGNORECASE):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Input rejected by safety guardrail.",
            )
    return cleaned


def normalize_domain_key(company: str) -> str:
    """Normalize a company name or URL into a consistent cache key."""
    text = company.strip().lower()
    if text.startswith(("http://", "https://")):
        parsed = urlparse(text)
        host = parsed.netloc.removeprefix("www.")
        return host or text
    text = re.sub(r"^www\.", "", text)
    text = re.sub(r"[^a-z0-9.-]+", "-", text).strip("-")
    return text


def is_safe_public_url(url: str) -> bool:
    """SSRF Guardrail: allow only http/https URLs resolving to public IP addresses."""
    try:
        parsed = urlparse(url)
    except ValueError:
        return False

    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False

    hostname = parsed.hostname.lower()
    if hostname in ("localhost", "127.0.0.1", "::1") or hostname.endswith(".local"):
        return False

    try:
        ip = ipaddress.ip_address(hostname)
        return not (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or ip.is_multicast
            or ip.is_reserved
        )
    except ValueError:
        # Hostname is a DNS name; resolve to verify it's not internal
        try:
            infos = socket.getaddrinfo(hostname, None)
            for info in infos:
                addr = ipaddress.ip_address(info[4][0])
                if (
                    addr.is_private
                    or addr.is_loopback
                    or addr.is_link_local
                    or addr.is_multicast
                    or addr.is_reserved
                ):
                    return False
        except socket.gaierror:
            return False
    return True


def parse_batch_csv(content: bytes, max_rows: int = 5) -> list[str]:
    """Parse uploaded CSV, enforce <= max_rows, sanitize, and deduplicate."""
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file must be UTF-8 encoded.",
        ) from exc

    reader = csv.reader(io.StringIO(text))
    rows = [r for r in reader if r and any(cell.strip() for cell in r)]
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file is empty.",
        )

    # Skip header if first cell looks like a column title
    first_cell = rows[0][0].strip().lower()
    if first_cell in {"company", "company_name", "name", "domain", "organization"}:
        rows = rows[1:]

    if not rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV contains no company rows.",
        )
    if len(rows) > max_rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Batch CSV supports up to {max_rows} companies at a time (got {len(rows)}).",
        )

    seen_keys: set[str] = set()
    companies: list[str] = []
    for row in rows:
        candidate = sanitize_company_input(row[0])
        key = normalize_domain_key(candidate)
        if key not in seen_keys:
            seen_keys.add(key)
            companies.append(candidate)
    return companies


def verify_citations(
    brief: CompanyBrief, collected_urls: set[str]
) -> tuple[CompanyBrief, list[str]]:
    """
    Deterministic Hallucination Guard:
    Ensures every cited source_url exists in collected_urls from tool outputs.
    Any fabricated or ungrounded URL is cleared and its confidence downgraded.
    """
    normalized_collected = {u.rstrip("/") for u in collected_urls if u}
    violations: list[str] = []

    def _check_url(url: str) -> bool:
        if not url:
            return False
        return url.rstrip("/") in normalized_collected

    def _audit_evidence(field, label: str):
        if field.source_url and not _check_url(field.source_url):
            violations.append(f"{label}: unverified URL {field.source_url}")
            field.source_url = ""
            field.confidence = "Not found"
            if field.value and field.value != "Not found":
                field.confidence = "Inferred"
        elif not field.source_url and field.confidence == "Verified":
            field.confidence = "Inferred"

    _audit_evidence(brief.summary, "summary")
    _audit_evidence(brief.company_size, "company_size")
    _audit_evidence(brief.gst_number, "gst_number")
    _audit_evidence(brief.industry_sector, "industry_sector")
    _audit_evidence(brief.industry_category, "industry_category")
    _audit_evidence(brief.industry_type, "industry_type")

    for idx, ev in enumerate(brief.classification.evidence):
        _audit_evidence(ev, f"classification.evidence[{idx}]")
    for idx, loc in enumerate(brief.locations):
        _audit_evidence(loc, f"locations[{idx}]")
    for idx, news in enumerate(brief.recent_news):
        _audit_evidence(news, f"recent_news[{idx}]")

    for idx, comp in enumerate(brief.competitors):
        if comp.source_url and not _check_url(comp.source_url):
            violations.append(f"competitors[{idx}]: unverified URL {comp.source_url}")
            comp.source_url = ""
            comp.confidence = "Inferred"

    valid_dms = []
    for idx, dm in enumerate(brief.decision_makers):
        if dm.source_url and not _check_url(dm.source_url):
            violations.append(
                f"decision_makers[{idx}]: unverified URL {dm.source_url}"
            )
            # Never keep unverified decision-maker contacts with fabricated URLs
            continue
        if not dm.source_url and dm.confidence == "Verified":
            dm.confidence = "Inferred"
        valid_dms.append(dm)
    brief.decision_makers = valid_dms

    valid_reps = []
    for idx, rep in enumerate(brief.representatives_hr):
        if rep.source_url and not _check_url(rep.source_url):
            violations.append(
                f"representatives_hr[{idx}]: unverified URL {rep.source_url}"
            )
            continue
        if not rep.source_url and rep.confidence == "Verified":
            rep.confidence = "Inferred"
        valid_reps.append(rep)
    brief.representatives_hr = valid_reps

    brief.citation_audit_passed = len(violations) == 0
    return brief, violations
