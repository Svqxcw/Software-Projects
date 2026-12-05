import html
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path

BASE_DIR = Path("/Applications/XAMPP/htdocs/Cybersec")
NEWS_FILE = BASE_DIR / "news.json"

FEEDS = [
    ("CERT Polska", "https://cert.pl/feed/", "Confirmed – Authoritative Source"),
    ("CISA Advisories", "https://www.cisa.gov/cybersecurity-advisories/all.xml", "Confirmed – Authoritative Source"),
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/", "Confirmed – Multiple Sources"),
    ("The Hacker News", "https://feeds.feedburner.com/TheHackersNews", "Confirmed – Multiple Sources"),
    ("Niebezpiecznik", "https://niebezpiecznik.pl/feed/", "Confirmed – Multiple Sources"),
]


def defang(text: str) -> str:
    text = re.sub(r"https?://", "hxxp[:]//", text, flags=re.IGNORECASE)
    text = re.sub(r"\b([a-zA-Z0-9-]+)\.([a-zA-Z]{2,})\b", r"\1[.]\2", text)
    return text


def clean_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    text = re.sub(r"\[\.\.\.\]|View CSAF Summary\s*", "", text)
    return re.sub(r"\s+", " ", text).strip()


def smart_summary(desc: str, max_len: int = 380) -> str:
    if len(desc) <= max_len:
        return defang(desc)
    cut = desc[:max_len]
    last_dot = cut.rfind(". ")
    if last_dot > 140:
        cut = cut[: last_dot + 1]
    else:
        cut = cut.rsplit(" ", 1)[0] + "…"
    return defang(cut)


def extract_iocs(text: str) -> list[dict]:
    cves = sorted(set(re.findall(r"\bCVE-\d{4}-\d{4,7}\b", text, flags=re.IGNORECASE)))
    return [{"type": "cve", "value": c.upper()} for c in cves]


def classify(title: str, desc: str) -> tuple[str, str]:
    blob = f"{title} {desc}".lower()
    if any(k in blob for k in ["ransomware", "lockbit", "encrypt", "okup"]):
        return "Ransomware", "High"
    if any(k in blob for k in ["phishing", "smishing", "oszustw", "podszyw", "campaign", "lure", "scam"]):
        return "Phishing", "Medium"
    if any(k in blob for k in ["breach", "leak", "wyciek", "wykrad", "exposed", "stolen data", "information disclosure"]):
        return "Data Breach", "High"
    if any(k in blob for k in ["cve-", "zero-day", "0-day", "vulnerability", "podatnoś", "rce", "exploit", "kev"]):
        sev = (
            "Critical"
            if any(k in blob for k in ["zero-day", "0-day", "critical", "krytyczn", "actively exploited", "rce"])
            else "High"
        )
        return "Vulnerability", sev
    return "Incident", "Medium"


def build_recommendation(category: str, severity: str, iocs: list[dict], source_name: str) -> str:
    cve_list = ", ".join(i["value"] for i in iocs[:3])
    if category == "Vulnerability":
        target = f" ({cve_list})" if cve_list else ""
        if severity == "Critical":
            return f"Pilnie zaktualizuj podatne oprogramowanie{target} do najnowszej wersji producenta i sprawdź logi pod kątem śladów wcześniejszej eksploatacji."
        return f"Zainstaluj poprawki bezpieczeństwa producenta{target} oraz ogranicz ekspozycję paneli zarządzania w sieci."
    if category == "Ransomware":
        return "Zweryfikuj aktualność kopii zapasowych (offline), załataj wektory dostępu zdalnego (VPN/RDP) i monitoruj ruch boczny w sieci."
    if category == "Phishing":
        return "Ostrzeż użytkowników przed kampanią, zablokuj podejrzane domeny/nadawców na bramce pocztowej i wymuś uwierzytelnianie wieloskładnikowe (MFA)."
    if category == "Data Breach":
        return "Sprawdź, czy incydent dotyczy używanych usług lub kont; wymuś reset haseł, unieważnij aktywne sesje i monitoruj próby wyłudzeń."
    return f"Zapoznaj się ze szczegółami komunikatu w źródle ({source_name}) i zweryfikuj, czy problem dotyczy Twojej infrastruktury."


def load_existing() -> list:
    if not NEWS_FILE.exists():
        return []
    try:
        data = json.loads(NEWS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else data.get("items", [])
    except Exception:
        return []


def fetch_feed(source_name: str, url: str, status: str) -> list:
    req = urllib.request.Request(url, headers={"User-Agent": "NEONVEIL-CTI-Bot/1.0"})
    items = []
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            xml_data = resp.read()
        root = ET.fromstring(xml_data)
        for entry in root.findall(".//item")[:8]:
            title = clean_html(entry.findtext("title", ""))
            link = (entry.findtext("link") or "").strip()
            pub_raw = entry.findtext("pubDate", "")
            desc = clean_html(entry.findtext("description", ""))
            if not title:
                continue
            try:
                dt = parsedate_to_datetime(pub_raw)
                pub_str = dt.strftime("%Y-%m-%d %H:%M")
            except Exception:
                pub_str = datetime.now().strftime("%Y-%m-%d %H:%M")

            full_text = f"{title} {desc}"
            category, severity = classify(title, desc)
            iocs = extract_iocs(full_text)
            summary = smart_summary(desc)
            recommendation = build_recommendation(category, severity, iocs, source_name)

            items.append({
                "id": link or title,
                "status": status,
                "title": defang(title),
                "category": category,
                "severity": severity,
                "severityNote": f"{source_name} — {category} ({severity}).",
                "published": pub_str,
                "sources": [{"name": source_name, "url": link}] if link else [source_name],
                "summary": summary,
                "recommendation": recommendation,
                "iocs": iocs,
            })
    except Exception as e:
        print(f"[WARN] {source_name}: {e}")
    return items


def main():
    existing = load_existing()
    seen_ids = {item.get("id") or item.get("title") for item in existing}
    new_entries = []

    for source_name, url, status in FEEDS:
        for item in fetch_feed(source_name, url, status):
            if item["id"] not in seen_ids:
                seen_ids.add(item["id"])
                new_entries.append(item)

    if new_entries:
        merged = (new_entries + existing)[:60]
        NEWS_FILE.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[OK] Dodano {len(new_entries)} nowych wpisów.")
    else:
        print("[OK] Brak nowych wpisów.")


if __name__ == "__main__":
    main()