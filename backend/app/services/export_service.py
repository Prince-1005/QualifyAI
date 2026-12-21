import csv
import io
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.db.models import CompanyBrief

INK = colors.HexColor("#111111")
MUTED = colors.HexColor("#4A463E")
PAPER = colors.HexColor("#F4F1EA")
SIGNAL = colors.HexColor("#FF5500")
SIGNAL_TINT = colors.HexColor("#FFF1E8")
VERIFIED_INK = colors.HexColor("#14532D")
INFERRED_INK = colors.HexColor("#78350F")
RULE_LIGHT = colors.HexColor("#CFC9BC")


def brief_to_csv_bytes(brief: CompanyBrief) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Section", "Field", "Value", "Confidence", "Source URL"])
    writer.writerow(["Meta", "Company", brief.company_name, "Verified", ""])
    writer.writerow(["Meta", "Domain", brief.normalized_domain or "Not found", "", ""])
    writer.writerow(
        ["Meta", "Citation Audit Passed", str(brief.citation_audit_passed), "", ""]
    )
    writer.writerow(["Meta", "Generated At", brief.generated_at.isoformat(), "", ""])

    writer.writerow(
        ["01 Classification", "Category", brief.classification.category, "", ""]
    )
    if brief.classification.rationale:
        writer.writerow(
            ["01 Classification", "Rationale", brief.classification.rationale, "", ""]
        )
    for ev in brief.classification.evidence:
        writer.writerow(
            ["01 Classification", "Evidence", ev.value, ev.confidence, ev.source_url]
        )

    writer.writerow(
        [
            "02 Profile",
            "Summary",
            brief.summary.value,
            brief.summary.confidence,
            brief.summary.source_url,
        ]
    )
    writer.writerow(
        [
            "02 Profile",
            "Company Size",
            brief.company_size.value,
            brief.company_size.confidence,
            brief.company_size.source_url,
        ]
    )
    writer.writerow(
        [
            "02 Profile",
            "GST Number",
            brief.gst_number.value,
            brief.gst_number.confidence,
            brief.gst_number.source_url,
        ]
    )
    for label, field in (
        ("Industry Sector", brief.industry_sector),
        ("Industry Category", brief.industry_category),
        ("Industry Type", brief.industry_type),
    ):
        val = (
            f"{field.value} — {field.description}"
            if field.description
            else field.value
        )
        writer.writerow(
            ["02 Profile", label, val, field.confidence, field.source_url]
        )
    for loc in brief.locations:
        writer.writerow(
            ["02 Profile", "Location", loc.value, loc.confidence, loc.source_url]
        )
    for news in brief.recent_news:
        writer.writerow(
            ["03 News", "Article", news.value, news.confidence, news.source_url]
        )
    for comp in brief.competitors:
        writer.writerow(
            [
                "04 Competitors",
                comp.name,
                comp.reason,
                comp.confidence,
                comp.source_url,
            ]
        )
    for dm in brief.decision_makers:
        writer.writerow(
            [
                "05 Decision-Makers",
                dm.name,
                dm.role,
                dm.confidence,
                dm.source_url,
            ]
        )
    for rep in brief.representatives_hr:
        writer.writerow(
            [
                "06 Representatives / HR",
                f"{rep.name} ({rep.designation})",
                f"Mobile: {rep.mobile_number} | Email: {rep.email_id}",
                rep.confidence,
                rep.source_url,
            ]
        )
    for idx, q in enumerate(brief.meeting_prep.discovery_questions, start=1):
        writer.writerow(
            ["07 Meeting Prep", f"Discovery Question {idx}", q, "Inferred", ""]
        )
    for idx, obj in enumerate(brief.meeting_prep.likely_objections, start=1):
        writer.writerow(
            [
                "07 Meeting Prep",
                f"Objection {idx}",
                f"{obj.objection} -> {obj.suggested_response}",
                "Inferred",
                "",
            ]
        )
    for idx, iq in enumerate(brief.interview_questions, start=1):
        writer.writerow(
            ["08 Interview Questions", f"Question {idx}", iq, "Inferred", ""]
        )
    return buf.getvalue().encode("utf-8")


def _draw_page_chrome(canvas, doc):
    """Consistent editorial header/footer with clean margins and page numbering."""
    canvas.saveState()
    page_w, page_h = letter
    left = doc.leftMargin
    right = page_w - doc.rightMargin

    # Top rule
    canvas.setStrokeColor(INK)
    canvas.setLineWidth(0.75)
    canvas.line(left, page_h - 0.48 * inch, right, page_h - 0.48 * inch)
    canvas.setFont("Helvetica-Bold", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(left, page_h - 0.42 * inch, "QUALIFYAI // COMPANY QUALIFICATION BULLETIN")

    # Bottom rule + page number
    canvas.line(left, 0.48 * inch, right, 0.48 * inch)
    canvas.setFont("Helvetica", 7.5)
    canvas.drawString(left, 0.34 * inch, "Citations audited against retrieved sources")
    canvas.drawRightString(right, 0.34 * inch, f"Page {doc.page}")
    canvas.restoreState()


def brief_to_pdf_bytes(brief: CompanyBrief) -> bytes:
    """Generate a cleanly aligned, margined PDF containing every field of CompanyBrief."""
    buf = io.BytesIO()
    margin = 0.65 * inch
    content_width = letter[0] - (2 * margin)  # 7.20 inches

    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=0.68 * inch,
        bottomMargin=0.65 * inch,
        title=f"{brief.company_name} — Qualification Brief",
    )

    base = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "QTitle",
        parent=base["Title"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=INK,
        alignment=0,
        spaceAfter=6,
    )
    section_style = ParagraphStyle(
        "QSection",
        parent=base["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=INK,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "QBody",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13.5,
        textColor=INK,
        wordWrap="CJK",
    )
    bold_style = ParagraphStyle(
        "QBold",
        parent=body_style,
        fontName="Helvetica-Bold",
    )
    meta_label_style = ParagraphStyle(
        "QMetaLabel",
        parent=body_style,
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11.5,
        textColor=MUTED,
    )
    url_style = ParagraphStyle(
        "QUrl",
        parent=body_style,
        fontName="Courier",
        fontSize=7.5,
        leading=10.5,
        textColor=MUTED,
        wordWrap="CJK",
    )

    def _p(text: str, style: ParagraphStyle = body_style) -> Paragraph:
        return Paragraph(escape(text or ""), style)

    def _conf_tag(conf: str) -> str:
        color = (
            "#14532D"
            if conf == "Verified"
            else "#78350F"
            if conf == "Inferred"
            else "#4A463E"
        )
        return f'<font color="{color}"><b>[{escape(conf)}]</b></font>'

    def _src_para(url: str) -> Paragraph:
        if not url:
            return _p("—", url_style)
        return Paragraph(
            f'<a href="{escape(url)}">{escape(url)}</a>',
            url_style,
        )

    story = []

    # Masthead Title
    story.append(_p(brief.company_name, title_style))

    # Masthead Metadata Grid
    cat = brief.classification.category
    audit_text = (
        "Passed" if brief.citation_audit_passed else "Unverified claims downgraded"
    )
    generated_str = brief.generated_at.strftime("%Y-%m-%d %H:%M UTC")
    meta_rows = [
        [
            _p("DOMAIN", meta_label_style),
            _p(brief.normalized_domain or "Not found", body_style),
            _p("CLASSIFICATION", meta_label_style),
            _p(cat, bold_style),
        ],
        [
            _p("CITATION AUDIT", meta_label_style),
            _p(audit_text, body_style),
            _p("GENERATED", meta_label_style),
            _p(generated_str, body_style),
        ],
    ]
    meta_table = Table(
        meta_rows,
        colWidths=[1.15 * inch, 2.45 * inch, 1.25 * inch, 2.35 * inch],
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), PAPER),
                ("BOX", (0, 0), (-1, -1), 1.0, INK),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, RULE_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 10))

    # 01 / Classification
    story.append(_p("01 / BUSINESS MODEL CLASSIFICATION & EVIDENCE", section_style))
    verdict = (
        f"{brief.company_name} is both a B2B and B2C company."
        if cat == "Both"
        else f"{brief.company_name} is a {cat} company."
        if cat in ("B2B", "B2C")
        else f"{brief.company_name} classification: Not found in retrieved sources."
    )
    verdict_content = [_p(verdict, bold_style)]
    if brief.classification.rationale:
        verdict_content.append(Spacer(1, 4))
        verdict_content.append(_p(brief.classification.rationale, body_style))

    verdict_box = Table([[verdict_content]], colWidths=[content_width])
    verdict_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SIGNAL_TINT),
                ("BOX", (0, 0), (-1, -1), 0.8, INK),
                ("LINEBEFORE", (0, 0), (0, -1), 4.0, SIGNAL),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(verdict_box)
    story.append(Spacer(1, 6))

    if brief.classification.evidence:
        ev_rows = [
            [
                _p("Evidence", meta_label_style),
                _p("Confidence", meta_label_style),
                _p("Source URL", meta_label_style),
            ]
        ]
        for ev in brief.classification.evidence:
            ev_rows.append(
                [
                    _p(ev.value, body_style),
                    Paragraph(_conf_tag(ev.confidence), body_style),
                    _src_para(ev.source_url),
                ]
            )
        ev_table = Table(
            ev_rows, colWidths=[3.70 * inch, 1.00 * inch, 2.50 * inch], repeatRows=1
        )
        ev_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(ev_table)
    else:
        story.append(_p("Not found in retrieved sources.", body_style))

    # 02 / Company Profile
    story.append(_p("02 / COMPANY PROFILE", section_style))
    prof_rows = [
        [
            _p("Field", meta_label_style),
            _p("Details", meta_label_style),
            _p("Confidence", meta_label_style),
            _p("Source URL", meta_label_style),
        ],
        [
            _p("Summary", bold_style),
            _p(brief.summary.value, body_style),
            Paragraph(_conf_tag(brief.summary.confidence), body_style),
            _src_para(brief.summary.source_url),
        ],
        [
            _p("Company Size", bold_style),
            _p(brief.company_size.value, body_style),
            Paragraph(_conf_tag(brief.company_size.confidence), body_style),
            _src_para(brief.company_size.source_url),
        ],
        [
            _p("GST Number", bold_style),
            _p(brief.gst_number.value, body_style),
            Paragraph(_conf_tag(brief.gst_number.confidence), body_style),
            _src_para(brief.gst_number.source_url),
        ],
        *[
            [
                _p(lbl, bold_style),
                _p(
                    f"{fld.value}: {fld.description}" if fld.description else fld.value,
                    body_style,
                ),
                Paragraph(_conf_tag(fld.confidence), body_style),
                _src_para(fld.source_url),
            ]
            for lbl, fld in (
                ("Industry Sector", brief.industry_sector),
                ("Industry Category", brief.industry_category),
                ("Industry Type", brief.industry_type),
            )
        ],
    ]
    if brief.locations:
        for loc in brief.locations:
            prof_rows.append(
                [
                    _p("Location / HQ", bold_style),
                    _p(loc.value, body_style),
                    Paragraph(_conf_tag(loc.confidence), body_style),
                    _src_para(loc.source_url),
                ]
            )
    else:
        prof_rows.append(
            [
                _p("Location / HQ", bold_style),
                _p("Not found in retrieved sources.", body_style),
                Paragraph(_conf_tag("Not found"), body_style),
                _p("—", url_style),
            ]
        )

    prof_table = Table(
        prof_rows,
        colWidths=[1.10 * inch, 2.85 * inch, 0.95 * inch, 2.30 * inch],
        repeatRows=1,
    )
    prof_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                ("BOX", (0, 0), (-1, -1), 0.75, INK),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(prof_table)

    # 03 / Recent News
    story.append(_p("03 / RECENT NEWS", section_style))
    if brief.recent_news:
        news_rows = [
            [
                _p("Headline / Update", meta_label_style),
                _p("Confidence", meta_label_style),
                _p("Source URL", meta_label_style),
            ]
        ]
        for n in brief.recent_news:
            news_rows.append(
                [
                    _p(n.value, body_style),
                    Paragraph(_conf_tag(n.confidence), body_style),
                    _src_para(n.source_url),
                ]
            )
        news_table = Table(
            news_rows,
            colWidths=[3.70 * inch, 1.00 * inch, 2.50 * inch],
            repeatRows=1,
        )
        news_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(news_table)
    else:
        story.append(_p("Not found in retrieved sources.", body_style))

    # 04 / Competitors
    story.append(_p("04 / KEY COMPETITORS", section_style))
    if brief.competitors:
        comp_rows = [
            [
                _p("Competitor", meta_label_style),
                _p("Relevance", meta_label_style),
                _p("Confidence", meta_label_style),
                _p("Source URL", meta_label_style),
            ]
        ]
        for c in brief.competitors:
            comp_rows.append(
                [
                    _p(c.name, bold_style),
                    _p(c.reason, body_style),
                    Paragraph(_conf_tag(c.confidence), body_style),
                    _src_para(c.source_url),
                ]
            )
        comp_table = Table(
            comp_rows,
            colWidths=[1.40 * inch, 2.55 * inch, 0.95 * inch, 2.30 * inch],
            repeatRows=1,
        )
        comp_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(comp_table)
    else:
        story.append(_p("Not found in retrieved sources.", body_style))

    # 05 / Decision-Makers
    story.append(_p("05 / DECISION-MAKERS", section_style))
    if brief.decision_makers:
        dm_rows = [
            [
                _p("Name", meta_label_style),
                _p("Role", meta_label_style),
                _p("Confidence", meta_label_style),
                _p("Source URL", meta_label_style),
            ]
        ]
        for dm in brief.decision_makers:
            dm_rows.append(
                [
                    _p(dm.name, bold_style),
                    _p(dm.role, body_style),
                    Paragraph(_conf_tag(dm.confidence), body_style),
                    _src_para(dm.source_url),
                ]
            )
        dm_table = Table(
            dm_rows,
            colWidths=[1.60 * inch, 2.35 * inch, 0.95 * inch, 2.30 * inch],
            repeatRows=1,
        )
        dm_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(dm_table)
    else:
        story.append(
            _p(
                "Not found in retrieved sources. Public leadership contacts are never invented.",
                body_style,
            )
        )

    # 06 / Representative & HR Contacts
    story.append(_p("06 / REPRESENTATIVE & HR CONTACTS", section_style))
    if brief.representatives_hr:
        rep_rows = [
            [
                _p("Name / Designation", meta_label_style),
                _p("Mobile / Email", meta_label_style),
                _p("Confidence", meta_label_style),
                _p("Source URL", meta_label_style),
            ]
        ]
        for rep in brief.representatives_hr:
            rep_rows.append(
                [
                    _p(f"{rep.name} ({rep.designation})", bold_style),
                    _p(
                        f"Mobile: {rep.mobile_number}\nEmail: {rep.email_id}",
                        body_style,
                    ),
                    Paragraph(_conf_tag(rep.confidence), body_style),
                    _src_para(rep.source_url),
                ]
            )
        rep_table = Table(
            rep_rows,
            colWidths=[1.75 * inch, 2.20 * inch, 0.95 * inch, 2.30 * inch],
            repeatRows=1,
        )
        rep_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(rep_table)
    else:
        story.append(
            _p(
                "Not found in retrieved sources. Public contact numbers and emails are never invented.",
                body_style,
            )
        )

    # 07 / Tailored Meeting Prep
    story.append(_p("07 / TAILORED MEETING PREPARATION", section_style))
    if brief.meeting_prep.discovery_questions:
        q_rows = [[_p("#", meta_label_style), _p("Discovery Question", meta_label_style)]]
        for idx, q in enumerate(brief.meeting_prep.discovery_questions, start=1):
            q_rows.append([_p(f"0{idx}", bold_style), _p(q, body_style)])
        q_table = Table(q_rows, colWidths=[0.45 * inch, content_width - 0.45 * inch], repeatRows=1)
        q_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(q_table)
        story.append(Spacer(1, 8))

    if brief.meeting_prep.likely_objections:
        obj_rows = [
            [
                _p("Likely Objection", meta_label_style),
                _p("Suggested Response", meta_label_style),
            ]
        ]
        for obj in brief.meeting_prep.likely_objections:
            obj_rows.append(
                [_p(obj.objection, bold_style), _p(obj.suggested_response, body_style)]
            )
        obj_table = Table(
            obj_rows, colWidths=[2.60 * inch, content_width - 2.60 * inch], repeatRows=1
        )
        obj_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(obj_table)

    # 08 / Interview Questions (for Candidate to Ask Interviewer)
    story.append(
        _p("08 / INTERVIEW QUESTIONS TO ASK THE INTERVIEWER", section_style)
    )
    if brief.interview_questions:
        iq_rows = [
            [_p("#", meta_label_style), _p("Question", meta_label_style)]
        ]
        for idx, iq in enumerate(brief.interview_questions, start=1):
            iq_rows.append([_p(f"0{idx}", bold_style), _p(iq, body_style)])
        iq_table = Table(
            iq_rows,
            colWidths=[0.45 * inch, content_width - 0.45 * inch],
            repeatRows=1,
        )
        iq_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), PAPER),
                    ("BOX", (0, 0), (-1, -1), 0.75, INK),
                    ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(iq_table)
    else:
        story.append(_p("Not found in retrieved sources.", body_style))

    doc.build(story, onFirstPage=_draw_page_chrome, onLaterPages=_draw_page_chrome)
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
