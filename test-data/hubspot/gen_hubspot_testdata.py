"""Generate fake HubSpot import CSVs with deliberate data-quality problems.

All people and companies are invented; every domain is a subdomain of example.com (reserved, never real; HubSpot rejects bare .example).
Usage: python -I gen_hubspot_testdata.py <out_dir>
"""
import csv
import random
import sys
from datetime import date, timedelta
from pathlib import Path

random.seed(20261008)
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

FIRST = ["Anna", "Erik", "Lars", "Karin", "Johan", "Maria", "Nils", "Sofia", "Mikael", "Elin",
         "Henrik", "Ingrid", "Oskar", "Linnea", "Magnus", "Freja", "Mads", "Sanna", "Jukka", "Aino",
         "Ola", "Kari", "Pekka", "Ida", "Gustav", "Astrid", "Rasmus", "Maja", "Timo", "Emilia"]
LAST = ["Andersson", "Johansson", "Karlsson", "Nilsson", "Eriksson", "Larsen", "Hansen", "Nielsen",
        "Jensen", "Virtanen", "Korhonen", "Lindqvist", "Ekström", "Bergström", "Sjöberg", "Holm",
        "Dahl", "Halvorsen", "Mäkinen", "Lund", "Berg", "Strand", "Øster", "Åkesson", "Wikström"]
PREFIX = ["Fjord", "Nord", "Björk", "Granit", "Polar", "Viking", "Skog", "Havs", "Fjäll", "Ljus",
          "Snö", "Sol", "Storm", "Ek", "Lin", "Berg", "Älv", "Is", "Kust", "Dal"]
SUFFIX = ["Tech", "Bygg", "Logistik", "Data", "Energi", "Konsult", "Media", "Design", "Industri",
          "Handel", "Med", "Fastighet", "Solutions", "Systems", "Verkstad"]
LEGAL = {"SE": "AB", "NO": "AS", "DK": "ApS", "FI": "Oy"}
COUNTRY = {"SE": "Sweden", "NO": "Norway", "DK": "Denmark", "FI": "Finland"}
CC = {"SE": "+46", "NO": "+47", "DK": "+45", "FI": "+358"}
INDUSTRY = ["COMPUTER_SOFTWARE", "CONSTRUCTION", "LOGISTICS_AND_SUPPLY_CHAIN", "RENEWABLES_ENVIRONMENT",
            "MANAGEMENT_CONSULTING", "MARKETING_AND_ADVERTISING", "INDUSTRIAL_AUTOMATION",
            "WHOLESALE", "MEDICAL_DEVICES", "REAL_ESTATE"]
LIFECYCLE = ["subscriber", "lead", "marketingqualifiedlead", "salesqualifiedlead", "opportunity", "customer"]


def ascii_slug(s):
    t = s.lower()
    for a, b in {"å": "a", "ä": "a", "ö": "o", "ø": "o", "æ": "ae", " ": ""}.items():
        t = t.replace(a, b)
    return t


def phone(cc):
    return f"{CC[cc]} {random.randint(10, 99)} {random.randint(100, 999)} {random.randint(10, 99)} {random.randint(10, 99)}"


def blank(p):
    return random.random() < p


# ---------- companies (≈120, ~15 duplicates) ----------
companies = []
used = set()
while len(companies) < 105:
    cc = random.choice(list(LEGAL))
    base = f"{random.choice(PREFIX)}{random.choice(SUFFIX).lower()}"
    if base in used:
        continue
    used.add(base)
    name = f"{base.capitalize()} {LEGAL[cc]}"
    dom = f"{ascii_slug(base)}.example.com"
    companies.append({
        "Name": name,
        "Company Domain Name": "" if blank(0.10) else dom,
        "Industry": "" if blank(0.25) else random.choice(INDUSTRY),
        "Country/Region": COUNTRY[cc],
        "Phone Number": "" if blank(0.30) else phone(cc),
        "Lifecycle Stage": "" if blank(0.20) else random.choice(["lead", "opportunity", "customer"]),
        "_cc": cc, "_dom": dom,
    })

# duplicates: same company typed differently (case, www, accents, no legal suffix)
dup_companies = []
for c in random.sample([c for c in companies if c["Company Domain Name"]], 15):
    variant = random.choice(["www", "upper", "nosuffix", "accent"])
    d = dict(c)
    base_name = c["Name"].rsplit(" ", 1)[0]
    if variant == "www":
        d["Company Domain Name"] = "www." + c["_dom"]
    elif variant == "upper":
        d["Name"] = c["Name"].upper()
        d["Company Domain Name"] = ""
    elif variant == "nosuffix":
        d["Name"] = base_name
        d["Company Domain Name"] = ""
    else:
        d["Name"] = base_name.replace("o", "ö", 1) + " " + LEGAL[c["_cc"]]
        d["Company Domain Name"] = ""
    d["Industry"] = ""
    dup_companies.append(d)
# a few bad phone numbers
for c in random.sample(companies, 6):
    c["Phone Number"] = random.choice(["call reception", "n/a", "12", "+46-xx-123"])

all_companies = companies + dup_companies
random.shuffle(all_companies)

# ---------- contacts (≈420, ~30 duplicates) ----------
contacts = []
for i in range(390):
    co = random.choice(companies)
    fn, ln = random.choice(FIRST), random.choice(LAST)
    email = f"{ascii_slug(fn)}.{ascii_slug(ln)}{random.randint(1, 99)}@{co['_dom']}"
    contacts.append({
        "First Name": fn,
        "Last Name": "" if blank(0.08) else ln,
        "Email": email,
        "Phone Number": "" if blank(0.35) else phone(co["_cc"]),
        "Lifecycle Stage": "" if blank(0.25) else random.choice(LIFECYCLE),
        "Job Title": "" if blank(0.40) else random.choice(["CEO", "CFO", "Head of Sales", "Marketing Manager",
                                                           "IT Manager", "Operations Lead", "Buyer"]),
        "Company Name": "" if blank(0.15) else co["Name"],
    })
# duplicates: HubSpot merges identical emails on import, so real-world duplicates are the
# same person under another address (personal mail, typo) or with no email at all.
dups = []
for c in random.sample(contacts, 30):
    d = dict(c)
    local, dom = c["Email"].split("@")
    d["Email"] = random.choice([
        f"{local.split('.')[0]}@mail.example.com",           # personal address
        f"{local.replace('.', '')}@{dom}",                # typo / no dot
        "",                                               # no email
    ])
    d["Phone Number"] = ""
    d["Lifecycle Stage"] = ""
    dups.append(d)
# bad phones
for c in random.sample(contacts, 12):
    c["Phone Number"] = random.choice(["ring mig", "000", "N/A", "+47 abc 123", "1234"])
all_contacts = contacts + dups
random.shuffle(all_contacts)

# ---------- deals (≈90) ----------
STAGES = ["Appointment Scheduled", "Qualified To Buy", "Presentation Scheduled",
          "Decision Maker Bought-In", "Contract Sent", "Closed Won", "Closed Lost"]
today = date(2026, 10, 8)
deals = []
for i in range(90):
    co = random.choice(companies)
    stage = random.choice(STAGES)
    close = today + timedelta(days=random.randint(-400, 180))
    if stage not in ("Closed Won", "Closed Lost") and random.random() < 0.3:
        close = today - timedelta(days=random.randint(30, 300))  # open deal with a past close date
    deals.append({
        "Deal Name": f"{co['Name']} – {random.choice(['Licens', 'Pilot', 'Utökning', 'Renewal', 'Onboarding'])} {2025 + i % 2}",
        "Pipeline": "Sales Pipeline",
        "Deal Stage": stage,
        "Amount": "" if blank(0.25) else str(random.choice([15000, 48000, 90000, 120000, 250000, 600000])),
        "Close Date": "" if blank(0.15) else close.isoformat(),
        "Deal Type": "" if blank(0.5) else random.choice(["newbusiness", "existingbusiness"]),
    })

# ---------- tickets (≈60) ----------
TSTAGE = ["New", "Waiting on contact", "Waiting on us", "Closed"]
tickets = []
for i in range(60):
    tickets.append({
        "Ticket name": random.choice(["Kan inte logga in", "Faktura fel", "Integration fungerar inte",
                                      "Export saknar fält", "Fråga om licens", "Rapport laddar långsamt",
                                      "Byte av kontaktperson", "Dubbla kontakter"]) + f" #{1000 + i}",
        "Pipeline": "Support Pipeline",
        "Ticket status": random.choice(TSTAGE),
        "Category": "" if blank(0.40) else random.choice(["PRODUCT_ISSUE", "BILLING_ISSUE", "FEATURE_REQUEST", "GENERAL_INQUIRY"]),
        "Priority": "" if blank(0.30) else random.choice(["LOW", "MEDIUM", "HIGH"]),
    })


def write(name, rows):
    rows = [{k: v for k, v in r.items() if not k.startswith("_")} for r in rows]
    with open(out / name, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"{name}: {len(rows)} rows")


write("1-companies.csv", all_companies)
write("2-contacts.csv", all_contacts)
write("3-deals.csv", deals)
write("4-tickets.csv", tickets)
