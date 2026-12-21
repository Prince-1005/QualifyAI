"""Canonical Industry Sector, Category, and Type taxonomies with concise descriptions."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.db.models import CompanyBrief

INDUSTRY_SECTORS: dict[str, str] = {
    "Agriculture and Allied Industries": "Crop cultivation, forestry, horticulture, agri-inputs, and farm supply chains.",
    "Animal Husbandry and Dairying": "Livestock farming, dairy processing, poultry, and animal nutrition products.",
    "Auto Components": "Precision automotive parts, assemblies, braking, drivetrain, and EV sub-systems.",
    "Automobiles": "Design, manufacturing, and distribution of passenger, commercial, and two-wheeler vehicles.",
    "Aviation": "Airlines, airport operations, aircraft maintenance (MRO), and air cargo services.",
    "BFSI - Fintech & Financial Services": "Banking, digital payments, lending, insurance, wealth management, and financial software.",
    "Biotechnology": "Biopharma R&D, genomics, diagnostics, bio-agriculture, and industrial enzymes.",
    "Cement": "Clinker and cement manufacturing, ready-mix concrete, and building binders.",
    "Chemicals": "Specialty, bulk, industrial, and agro-chemical manufacturing and formulation.",
    "Consumer Durables": "Home appliances, consumer electronics, kitchenware, and lighting products.",
    "Defence Manufacturing": "Military hardware, avionics, naval systems, tactical gear, and aerospace defence.",
    "E-Commerce": "Online marketplaces, D2C retail storefronts, and digital commerce platforms.",
    "Education and Training": "Schools, universities, EdTech platforms, test prep, and corporate skill training.",
    "Electric Mobility": "EV powertrains, battery packs, charging infrastructure, and electric fleets.",
    "Electronics System Design & Manufacturing": "PCB assembly, embedded hardware, EMS contract manufacturing, and consumer hardware.",
    "Engineering and Capital Goods": "Industrial machinery, heavy equipment, EPC engineering, and plant automation.",
    "FMCG": "Fast-moving consumer goods including packaged foods, beverages, personal care, and home care.",
    "Gems and Jewellery": "Diamond cutting, bullion trading, fine jewellery manufacturing, and retail.",
    "Healthcare": "Hospitals, clinics, diagnostics, telemedicine, and health-tech platforms.",
    "Infrastructure": "Civil works, urban transit, water/trenchless pipelines, bridges, and industrial parks.",
    "IT & BPM": "Software development, enterprise IT consulting, cloud services, and business process management.",
    "Logistics": "Freight forwarding, warehousing, cold chain, last-mile delivery, and supply chain tech.",
    "Manufacturing": "Discrete and process manufacturing across industrial and commercial product lines.",
    "Media and Entertainment": "Broadcasting, streaming, film production, gaming, advertising, and digital publishing.",
    "Medical Devices": "Diagnostic imaging, surgical instruments, implants, and patient monitoring hardware.",
    "Metals and Mining": "Mineral extraction, smelting, aluminium, copper, zinc, and industrial alloys.",
    "MSME": "Micro, small, and medium enterprises spanning regional manufacturing and trade.",
    "Oil and Gas": "Upstream exploration, refining, LNG terminals, pipeline transport, and fuel distribution.",
    "Paper": "Pulp, packaging board, kraft paper, tissue, and printing paper manufacturing.",
    "Petrochemical": "Polymers, olefins, aromatics, synthetic fibres, and downstream petroleum chemicals.",
    "Pharmaceuticals": "APIs, generic formulations, biologics, contract research, and pharma distribution.",
    "Ports": "Maritime terminals, container handling, coastal shipping, and port logistics.",
    "Power": "Thermal, hydro, nuclear generation, grid transmission, and electricity distribution.",
    "Railways": "Rolling stock, railway signalling, track EPC, and rail freight operations.",
    "Real Estate": "Residential, commercial, industrial warehousing, and REIT property development.",
    "Renewable Energy": "Solar PV, wind, green hydrogen, energy storage, and clean-power IPPs.",
    "Retail": "Brick-and-mortar chains, supermarkets, specialty stores, and omnichannel commerce.",
    "Roads": "Highway construction, tollways, expressway EPC, and road asset maintenance.",
    "Science and Technology": "Applied R&D labs, scientific instrumentation, and deep-tech commercialization.",
    "Semiconductor": "Chip design (fabless/EDA), wafer fabrication, OSAT packaging, and semiconductor equipment.",
    "Services": "B2B/B2C professional, facility management, staffing, and operational services.",
    "Space Technology": "Launch vehicles, satellites, earth observation, and space communications.",
    "Steel": "Integrated steelmaking, flat/long rolled products, sponge iron, and alloy steel.",
    "Sugar": "Sugarcane crushing, refined sugar, ethanol distilling, and bagasse co-generation.",
    "Telecommunications": "Mobile/fiber network operators, 5G infrastructure, towers, and enterprise connectivity.",
    "Textiles": "Spinning, weaving, technical textiles, apparel manufacturing, and garment exports.",
    "Tourism and Hospitality": "Hotels, resorts, travel tech, airlines booking, and destination management.",
    # Additional standard sectors
    "Construction & Civil Engineering": "Residential, commercial, and specialized civil contracting and structural engineering.",
    "SaaS & Cloud Software": "Subscription cloud applications, developer tools, APIs, and enterprise software platforms.",
    "CleanTech & Sustainability": "Carbon accounting, waste recycling, water treatment, and circular-economy solutions.",
    "Food & Beverage Processing": "Packaged food processing, cold-pressed oils, dairy/grain milling, and beverage bottling.",
    "Legal & Professional Services": "Corporate law, audit, tax advisory, compliance, and management consulting.",
}

INDUSTRY_CATEGORIES: dict[str, str] = {
    "Large Scale": "Established enterprise with high revenue, multi-region operations, and typically 250+ employees.",
    "Medium Scale": "Mid-sized company with structured operations, growing market footprint, and roughly 50–250 employees.",
    "Small Scale": "Lean operating business with focused regional or niche reach and roughly 10–50 employees.",
    "Micro Scale": "Very small enterprise or early-stage local operator with under 10 employees and modest turnover.",
    "Startup": "High-growth, venture-backed or newly founded company iterating on product-market fit.",
    "MSME": "Registered Micro, Small, or Medium Enterprise under national MSME classification thresholds.",
    "MNC / Enterprise": "Multinational corporation operating subsidiaries and delivery centers across multiple countries.",
    "Conglomerate": "Diversified corporate group operating across multiple distinct industry verticals.",
}

INDUSTRY_TYPES: dict[str, str] = {
    "Private / LLP": "Privately held company (Private Limited / Pvt Ltd) or Limited Liability Partnership (LLP) not listed on public exchanges.",
    "Public Limited": "Publicly traded or widely held limited company listed on stock exchanges with public reporting.",
    "One Person Company (OPC)": "Single-promoter corporate entity with limited liability under Indian company law.",
    "Partnership / Proprietorship": "Unincorporated sole proprietorship or registered partnership owned directly by founders.",
    "Central Government": "Department, ministry, or statutory body directly operated by the central/federal government.",
    "State Government": "Department, board, or undertaking directly operated by a state/provincial government.",
    "Central PSU": "Central Public Sector Undertaking majority-owned by the central government.",
    "State PSU": "State Public Sector Undertaking majority-owned by a state government.",
    "Section 8 / Non-Profit / NGO": "Non-profit organization, trust, or Section 8 company reinvesting surplus into its mission.",
    "Foreign Subsidiary": "Local subsidiary incorporated in-country and owned by an overseas parent corporation.",
}


def _lookup_case_insensitive(mapping: dict[str, str], key: str) -> tuple[str, str] | None:
    low = key.strip().lower()
    if not low or low == "not found":
        return None
    for canon, desc in mapping.items():
        if canon.lower() == low:
            return canon, desc
    for canon, desc in mapping.items():
        if low in canon.lower() or canon.lower() in low:
            return canon, desc
    return None


def enrich_taxonomy_descriptions(brief: "CompanyBrief") -> "CompanyBrief":
    """Ensure industry sector, category, and type include crisp canonical descriptions."""
    for field_name, mapping in (
        ("industry_sector", INDUSTRY_SECTORS),
        ("industry_category", INDUSTRY_CATEGORIES),
        ("industry_type", INDUSTRY_TYPES),
    ):
        field = getattr(brief, field_name)
        match = _lookup_case_insensitive(mapping, field.value)
        if match:
            canon, desc = match
            field.value = canon
            if not field.description.strip():
                field.description = desc
        elif field.value.strip().lower() == "not found":
            field.description = ""
    return brief
