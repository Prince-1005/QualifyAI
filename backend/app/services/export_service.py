import csv
import io
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from app.db.models import CompanyBrief


def brief_to_csv_bytes(brief: CompanyBrief) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Field", "Value", "Confidence", "Source URL"])
    writer.writerow(["Company", brief.company_name, "Verified", ""])
    writer.writerow(["Classification", brief.classification.category, "", ""])
    for ev in brief.classification.evidence:
        writer.writerow(["Classification Evidence", ev.value, ev.confidence, ev.source_url])
    writer.writerow(
        ["Summary", brief.summary.value, brief.summary.confidence, brief.summary.source_url]
    )
    writer.writerow(
        [
            "Company Size",
            brief.company_size.value,
            brief.company_size.confidence,
            brief.company_size.source_url,
        ]
    )
    for loc in brief.locations:
        writer.writerow(["Location", loc.value, loc.confidence, loc.source_url])
    for news in brief.recent_news:
        writer.writerow(["Recent News", news.value, news.confidence, news.source_url])
    for comp in brief.competitors:
        writer.writerow(
            ["Competitor", f"{comp.name}: {comp.reason}", comp.confidence, comp.source_url]
        )
    for dm in brief.decision_makers:
        writer.writerow(
            ["Decision Maker", f"{dm.name} ({dm.role})", dm.confidence, dm.source_url]
        )
    for q in brief.meeting_prep.discovery_questions:
        writer.writerow(["Discovery Question", q, "Inferred", ""])
    for obj in brief.meeting_prep.likely_objections:
        writer.writerow(
            ["Objection / Response", f"{obj.objection} -> {obj.suggested_response}", "Inferred", ""]
        )
    return buf.getvalue().encode("utf-8")


def brief_to_pdf_bytes(brief: CompanyBrief) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, title=f"{brief.company_name} Brief")
    styles = getSampleStyleSheet()
    story = []

    def _add(text: str, style_name: str = "Normal", space: int = 6):
        safe = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        story.append(Paragraph(safe, styles[style_name]))
        story.append(Spacer(1, space))

    _add(f"Company Qualification Brief: {brief.company_name}", "Title", 10)
    cat = brief.classification.category
    verdict = (
        f"{brief.company_name} is both a B2B and B2C company."
        if cat == "Both"
        else f"{brief.company_name} is a {cat} company."
        if cat in ("B2B", "B2C")
        else f"{brief.company_name} classification: Not found."
    )
    _add(verdict, "Heading2", 4)
    if brief.classification.rationale:
        _add(brief.classification.rationale, "Normal", 4)
    for ev in brief.classification.evidence:
        _add(f"• {ev.value} [{ev.confidence}] ({ev.source_url or 'No URL'})")

    _add("Company Profile", "Heading2", 4)
    _add(
        f"Summary: {brief.summary.value} [{brief.summary.confidence}] ({brief.summary.source_url or 'No URL'})"
    )
    _add(
        f"Size: {brief.company_size.value} [{brief.company_size.confidence}] ({brief.company_size.source_url or 'No URL'})"
    )
    if brief.locations:
        locs = "; ".join(f"{l.value} [{l.confidence}]" for l in brief.locations)
        _add(f"Locations: {locs}")

    if brief.recent_news:
        _add("Recent News", "Heading2", 4)
        for n in brief.recent_news:
            _add(f"• {n.value} [{n.confidence}] ({n.source_url})")

    if brief.competitors:
        _add("Competitors", "Heading2", 4)
        for c in brief.competitors:
            _add(f"• {c.name}: {c.reason} [{c.confidence}] ({c.source_url or 'No URL'})")

    if brief.decision_makers:
        _add("Decision-Makers", "Heading2", 4)
        for dm in brief.decision_makers:
            _add(f"• {dm.name} — {dm.role} [{dm.confidence}] ({dm.source_url or 'No URL'})")

    _add("Tailored Meeting Prep", "Heading2", 4)
    _add("Discovery Questions:", "Heading3", 2)
    for idx, q in enumerate(brief.meeting_prep.discovery_questions, start=1):
        _add(f"{idx}. {q}")
    _add("Likely Objections & Responses:", "Heading3", 2)
    for obj in brief.meeting_prep.likely_objections:
        _add(f"• Objection: {obj.objection}")
        _add(f"  Response: {obj.suggested_response}")

    doc.build(story)
    return buf.getvalue()


def brief_to_chat_summary(brief: CompanyBrief) -> str:
    """Compact summary formatted for Telegram messages."""
    lines = [
        f"*{brief.company_name}* ({brief.classification.category})",
        f"Summary: {brief.summary.value} [{brief.summary.confidence}]",
        f"Size: {brief.company_size.value} [{brief.company_size.confidence}]",
    ]
    if brief.competitors:
        comps = ", ".join(c.name for c in brief.competitors[:3])
        lines.append(f"Competitors: {comps}")
    if brief.decision_makers:
        dms = ", ".join(f"{d.name} ({d.role})" for d in brief.decision_makers[:3])
        lines.append(f"Decision-Makers: {dms}")
    if brief.meeting_prep.discovery_questions:
        lines.append("\n*Discovery Questions:*")
        for idx, q in enumerate(brief.meeting_prep.discovery_questions[:3], start=1):
            lines.append(f"{idx}. {q}")
    if brief.summary.source_url:
        lines.append(f"\nPrimary Source: {brief.summary.source_url}")
    return "\n".join(lines)
