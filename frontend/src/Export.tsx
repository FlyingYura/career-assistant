import { useText } from "./i18n";
import { renderToStaticMarkup } from "react-dom/server";
import "./paper.css";

type Kind =
  | "name"
  | "section"
  | "project"
  | "bullet"
  | "contact"
  | "body"
  | "link"
  | "salutation";
type Block = { kind: Kind; value: string; label?: string };
type Props = { text: string; name: string };
export function blocks(text: string, resume = true) {
  const rows: Block[] = [];
  const plain = (line: string) =>
    line
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
      .replace(/\*\*|__|\x60/g, "")
      .trim();
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || /^[-_*]{3,}$/.test(line)) continue;
    const first = !rows.length;
    let kind: Kind = "body";
    if (resume && first && line.length < 110) kind = "name";
    else if (!resume && first && /^dear\b/i.test(line)) kind = "salutation";
    else if (/^###/.test(line)) kind = "project";
    else if (
      /^#{1,2}\s/.test(line) ||
      /^(experience|projects|education|skills|professional summary|languages|certifications|contact|technical skills|work experience|summary):?$/i.test(
        line,
      )
    )
      kind = "section";
    else if (/^[-*•]\s+/.test(line)) kind = "bullet";
    else if (/^https?:\/\/\S+$/.test(line)) kind = "link";
    else if (/@|github\.com\//i.test(line) && line.length < 300)
      kind = "contact";
    line = plain(line.replace(/^(?:#{1,6}|[-*•])\s+/, ""));
    if (kind === "name")
      line = line.replace(/\s*[-–—|]\s*(resume|résumé|cv)$/i, "");
    if (kind === "section" && /^contacts?$/i.test(line)) continue;
    if (kind === "contact")
      line = line
        .replace(
          /\.\s+(?=(?:Location|Email|GitHub|LinkedIn|Languages?|Phone):)/gi,
          "   |   ",
        )
        .replace(/^(?:Email|E-mail):\s*/i, "");
    const lead =
      kind === "bullet" || kind === "body"
        ? line.match(/^([^:]{2,32}:)\s+/)?.[0]
        : undefined;
    rows.push({
      kind,
      value: lead ? line.slice(lead.length) : line,
      label: lead,
    });
  }
  return rows;
}

function Paper({ text, name }: Props) {
  const t = useText();

  return (
    <article className={"paper " + (name === "Resume" ? "cv" : "letter")}>
      {blocks(text, name === "Resume").map(({ kind, value, label }, i) => (
        <div className={kind} key={i}>
          {label && <strong>{label}</strong>}
          {kind === "link" ? <a href={value}>{value}</a> : value}
        </div>
      ))}
    </article>
  );
}
export function Preview({ text }: { text: string }) {
  const t = useText();

  return (
    <details className="preview" open>
      <summary>{t("Document preview")}</summary>
      <Paper name="Resume" text={text} />
    </details>
  );
}
export function Export({ text, name }: Props) {
  const t = useText();

  async function doc() {
    const {
      Document,
      Packer,
      Paragraph,
      TextRun,
      ExternalHyperlink,
      HeadingLevel,
      BorderStyle,
    } = await import("docx");
    const children = blocks(text, name === "Resume").map(
      ({ kind, value, label }) => {
        const title = kind === "name",
          section = kind === "section",
          project = kind === "project",
          link = kind === "link",
          small = kind === "contact" || link;
        const style = {
          font: "Calibri",
          size: title ? 46 : section ? 23 : project ? 23 : small ? 19 : 22,
          color: section || link ? "116660" : small ? "435967" : "182D3A",
          bold: title || section || project || kind === "salutation",
        };
        const run = new TextRun({
          ...style,
          text: section ? value.toUpperCase() : value,
        });
        return new Paragraph({
          heading: title
            ? HeadingLevel.TITLE
            : section
              ? HeadingLevel.HEADING_1
              : project
                ? HeadingLevel.HEADING_2
                : undefined,
          children: [
            ...(label
              ? [new TextRun({ ...style, bold: true, text: label })]
              : []),
            link
              ? new ExternalHyperlink({ link: value, children: [run] })
              : run,
          ],
          bullet: kind === "bullet" ? { level: 0 } : undefined,
          indent: kind === "bullet" ? { left: 300, hanging: 250 } : undefined,
          keepNext: title || section || project || link,
          keepLines: small || kind === "bullet",
          widowControl: true,
          border: section
            ? {
                bottom: {
                  color: "BCD6D4",
                  style: BorderStyle.SINGLE,
                  size: 6,
                  space: 3,
                },
              }
            : { bottom: { style: BorderStyle.NONE } },
          spacing: {
            before: section ? 190 : project ? 120 : 0,
            after: section ? 115 : name === "Resume" ? 65 : 175,
            line: 280,
          },
        });
      },
    );
    const blob = await Packer.toBlob(
      new Document({
        title: name,
        sections: [
          {
            properties: {
              page: {
                size: { width: 11906, height: 16838 },
                margin: { top: 950, bottom: 950, left: 1080, right: 1080 },
              },
            },
            children,
          },
        ],
      }),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name + ".docx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function print() {
    const target = document.createElement("div");
    target.id = "print";
    target.innerHTML = renderToStaticMarkup(<Paper name={name} text={text} />);
    document.body.append(target);
    try {
      window.print();
    } finally {
      target.remove();
    }
  }
  return (
    <>
      <button onClick={print}>{t("Print / PDF")}</button>
      <button onClick={doc}>DOCX</button>
    </>
  );
}
