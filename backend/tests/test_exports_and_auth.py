from app.core.security import (
    create_access_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.db.models import (
    ClassificationResult,
    CompanyBrief,
    DescribedEvidenceField,
    EvidenceField,
    MeetingPrep,
    ObjectionResponse,
    RepresentativeContact,
)
from app.services.export_service import brief_to_csv_bytes, brief_to_pdf_bytes


def test_jwt_and_password_roundtrip():
    hashed = hash_password("SuperSecure123!")
    assert verify_password("SuperSecure123!", hashed) is True
    assert verify_password("wrong", hashed) is False

    token = create_access_token("user-123")
    payload = decode_token(token, token_type="access")
    assert payload["sub"] == "user-123"


def test_pdf_and_csv_exports():
    brief = CompanyBrief(
        company_name="TestCo",
        classification=ClassificationResult(category="B2B", evidence=[]),
        summary=EvidenceField(value="Cloud tooling", source_url="https://testco.com", confidence="Verified"),
        company_size=EvidenceField(value="100", source_url="", confidence="Inferred"),
        gst_number=EvidenceField(value="27AAACT2727Q1ZW", source_url="https://testco.com", confidence="Verified"),
        industry_sector=DescribedEvidenceField(value="IT & BPM", description="Enterprise software and cloud.", confidence="Verified"),
        industry_category=DescribedEvidenceField(value="Medium Scale", description="50-250 employees.", confidence="Inferred"),
        industry_type=DescribedEvidenceField(value="Private / LLP", description="Privately held entity.", confidence="Verified"),
        representatives_hr=[
            RepresentativeContact(
                name="Riya Sen",
                designation="Talent Lead",
                mobile_number="Not found",
                email_id="careers@testco.com",
                source_url="https://testco.com/contact",
                confidence="Verified",
            )
        ],
        meeting_prep=MeetingPrep(
            discovery_questions=["How do you handle scale?"],
            likely_objections=[
                ObjectionResponse(objection="Price", suggested_response="ROI in 30 days")
            ],
        ),
        interview_questions=[
            "How is the engineering team structured?",
            "What is the 12-month product roadmap?",
            "How do you measure customer onboarding success?",
            "What skills differentiate top performers here?",
            "How does this role impact revenue?",
        ],
    )
    csv_data = brief_to_csv_bytes(brief)
    pdf_data = brief_to_pdf_bytes(brief)
    assert b"TestCo" in csv_data
    assert b"27AAACT2727Q1ZW" in csv_data
    assert b"careers@testco.com" in csv_data
    assert b"How is the engineering team structured?" in csv_data
    assert pdf_data.startswith(b"%PDF")
