"""Recover simple two-column CVs whose PDF drawing order differs from reading order."""
from dataclasses import dataclass
import re

HEADINGS = {
    "Contact": ("contact", "contact information", "contact details", "contacts"),
    "Profile": ("profile", "summary", "professional summary", "about me"),
    "Experience": ("experience", "work experience", "professional experience"),
    "Relevant projects": ("projects", "relevant project", "relevant projects", "personal projects"),
    "Education": ("education",),
    "Technical skills": ("technical skills", "skills", "hard skills"),
    "Certifications": ("certifications", "certificates"),
    "Languages": ("languages",),
    "Soft skills": ("soft skills",),
}
LABELS = {alias: label for label, names in HEADINGS.items() for alias in names}


@dataclass
class Line:
    x: float
    y: float
    size: float
    text: str

    @property
    def heading(self):
        return LABELS.get(self.text.strip().rstrip(":").casefold())


def paragraphs(section, lines):
    """Unwrap narrow columns without swallowing a new list item or subheading."""
    result = []
    previous = None
    for line in lines:
        text = line.text.strip()
        gap = previous.y - line.y if previous else 0
        bullet = re.match(r"^[-*•]\s+", text)
        label = re.match(r"^[^:]{1,35}:\s+", text)
        if section == "Contact":
            result.append(text)
        elif section == "Relevant projects" and not bullet and (
                not previous or (gap > 2.4 * line.size and line.size > previous.size * 1.05)
        ) and len(text) < 100 and not text.endswith("."):
            result.append("### " + text)
        elif (section == "Relevant projects" and previous and gap > 2.6 * line.size
              and not result[-1].startswith("### ")):
            # Derive a short title from the source only when the object is explicit.
            subject = re.match(r"^(?:Implemented|Built|Developed) (.{3,50}?) (?:in|using|with|for) ", text)
            result.extend(["### " + (subject[1] if subject else "Additional project"), "- " + text])
        elif bullet:
            result.append("- " + text[bullet.end():])
        elif (not previous or result[-1].startswith("### ") or label or gap > 1.85 * line.size
              or (section in ("Soft skills", "Relevant projects", "Experience", "Languages")
                  and result[-1].endswith((".", "!", "?", ";")))):
            prefix = "- " if section in ("Soft skills", "Relevant projects", "Languages") else ""
            result.append(prefix + text)
        else:
            result[-1] += ("" if result[-1].endswith("-") else " ") + text
        previous = line
    return result


def reconstruct(fragments, width):
    anchors = sorted(f.x for f in fragments if f.heading)
    if len(anchors) < 3 or anchors[-1] - anchors[0] < width * .25:
        return None
    # Use the right-hand heading margin, not the middle of the page. Sidebars
    # often occupy considerably less than half the available width.
    right = anchors[-1]
    if any(min(x - anchors[0], right - x) > width * .08 for x in anchors):
        return None
    split = min(x for x in anchors if right - x <= width * .08) - width * .025
    sections = {}
    name = []
    for side in (False, True):
        column = [f for f in fragments if (f.x >= split) == side]
        rows = []
        for f in sorted(column, key=lambda item: (-round(item.y), item.x)):
            if rows and abs(rows[-1].y - f.y) < 1:
                rows[-1].text += f.text
            else:
                rows.append(Line(f.x, f.y, f.size, f.text))
        current = None
        for line in rows:
            if line.heading:
                current = line.heading
                if current in sections:
                    return None
                sections[current] = []
            elif current:
                sections[current].append(line)
            else:
                name.append(line)
    if not name or len(name) > 3 or len(sections) < 3 or not all(sections.values()):
        return None
    if any(line.size < max(f.size for f in fragments) * .8 for line in name):
        return None
    parts = ["# " + " ".join(line.text.strip() for line in name)]
    for heading in HEADINGS:
        if heading in sections:
            parts.append("## " + heading + "\n" + "\n".join(paragraphs(heading, sections[heading])))
    return "\n\n".join(parts)


def read_resume_pdf(path):
    from pypdf import PdfReader
    pages = PdfReader(str(path)).pages
    if len(pages) != 1 or pages[0].rotation:
        return {"text": "\n".join(page.extract_text() or "" for page in pages)}
    page = pages[0]
    fragments = []

    def collect(text, cm, tm, font, size):
        if text.strip():
            a, b, c, d, e, f = cm
            x, y = tm[4:6]
            fragments.append(Line(a*x+c*y+e, b*x+d*y+f, abs(size*a*tm[0]), text.strip("\r\n")))

    raw = page.extract_text(visitor_text=collect) or ""
    if not any("\n" in f.text or "\r" in f.text for f in fragments):
        layout = reconstruct(fragments, float(page.mediabox.width))
        if layout:
            return {"text": layout, "previous": raw}
    return {"text": raw}
