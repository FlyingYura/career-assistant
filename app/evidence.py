import re
from datetime import date

PLAN = re.compile(r"\b(future|plans?|planned|planning|todo|roadmap|no|never|not|without|learning|would like|coming soon|want to|next steps)\b", re.I)


def uncertain(line, chunk):
    return (chunk.get("source") == "github_projects.md" or
            PLAN.search(line + " " + chunk.get("section", "")))


def duration(text, aliases):
    """Count explicit durations and union overlapping YYYY-MM ranges."""
    durations, months = [0], set()
    names = "|".join(map(re.escape, aliases))
    term = rf"(?<!\w)(?:{names})(?!\w)"
    years = r"(\d+)\+?\s*(?:years?|yrs?)"
    now = date.today()
    for line in text.splitlines():
        if PLAN.search(line) or not re.search(term, line, re.I):
            continue
        for pattern in (rf"{years}\s+(?:(?:of|commercial|professional|experience|in|with)\s+)*{term}",
                        rf"{term}\s*[:(–-]?\s*{years}"):
            durations.extend(int(v) for v in re.findall(pattern, line, re.I))
        span = re.search(r"(\d{4})-(\d{2})\s*[-–—]\s*(?:(\d{4})-(\d{2})|present)", line, re.I)
        if span:
            start, m, end, n = span.groups()
            if 1 <= int(m) <= 12 and 1 <= int(n or now.month) <= 12:
                months.update(range(int(start)*12 + int(m), min(int(end or now.year)*12 + int(n or now.month),
                                                               now.year*12 + now.month)))
    return max(max(durations), len(months)/12)
