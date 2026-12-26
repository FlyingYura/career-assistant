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
import type { Template, ResumeRow, Run } from "./model";
type Props = {
  text: string;
  name: string;
  template?: Template;
  layout?: ResumeRow[] | null;
};
export function blocks(text: string, resume = true) {
  const rows: Block[] = [];
  const plain = (line: string) =>
    line
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
      .replace(/\*\*|__|\x60/g, "")
      .trim();
  let inContact = false;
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
      /^(profile|experience|projects|relevant projects?|education|skills|professional summary|languages|certifications|contact(?: information)?|technical skills|soft skills|work experience|summary):?$/i.test(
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
    if (kind === "section") {
      inContact = resume && /^contacts?(?: information)?$/i.test(line);
      if (inContact) continue;
    } else if (inContact && kind === "body") kind = "contact";
    if (kind === "contact")
      line = line
        .replace(
          /\.\s+(?=(?:Location|Email|GitHub|LinkedIn|Languages?|Phone):)/gi,
          "   |   ",
        )
        .replace(/^(?:Email|E-mail):\s*/i, "");
    if (inContact && kind === "contact" && rows.at(-1)?.kind === "contact") {
      const last = rows[rows.length - 1];
      if (last.value.length + line.length < 88) {
        last.value += "   |   " + line;
        continue;
      }
    }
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

export function asRows(text: string, resume = true): ResumeRow[] {
  return blocks(text, resume).map(({ kind, label, value }) => ({
    kind,
    runs: [
      ...(label ? [{ text: label, bold: true }] : []),
      ...(value ? [{ text: value }] : []),
    ],
  }));
}
export const rowText = (row: ResumeRow) => row.runs.map((r) => r.text).join("");
export const sourceLine = (row: ResumeRow) =>
  ({
    section: "## ",
    project: "### ",
    bullet: "- ",
    name: "# ",
    contact: "",
    link: "",
    body: "",
    salutation: "",
  })[row.kind] + rowText(row);
export function runStyle(r: Run) {
  return {
    fontFamily: r.font,
    fontSize: r.size ? r.size + "pt" : undefined,
    color: r.color,
    fontWeight: r.bold === undefined ? undefined : r.bold ? "bold" : "normal",
    fontStyle: r.italic ? "italic" : undefined,
    textDecoration: r.underline ? "underline" : undefined,
  };
}
function Paper({ text, name, template = "Modern", layout }: Props) {
  return (
    <article
      className={"paper " + (name === "Resume" ? "cv " + template : "letter")}
    >
      {(layout ?? asRows(text, name === "Resume")).map((row, i) => {
        const children = row.runs.map((r, k) => (
          <span key={k} style={runStyle(r)}>
            {r.text}
          </span>
        ));
        const url = rowText(row);
        return (
          <div
            className={row.kind}
            key={i}
            style={{ textAlign: row.align, whiteSpace: "pre-wrap" }}
          >
            {row.kind === "link" && /^https?:\/\/\S+$/i.test(url) ? (
              <a href={url}>{children}</a>
            ) : children.length ? (
              children
            ) : (
              <br />
            )}
          </div>
        );
      })}
    </article>
  );
}
export function Preview({
  text,
  template,
  layout,
}: Pick<Props, "text" | "template" | "layout">) {
  const t = useText();

  return (
    <details className="preview" open>
      <summary>{t("Document preview")}</summary>
      <Paper name="Resume" text={text} template={template} layout={layout} />
    </details>
  );
}
export function Export({ text, name, template = "Modern", layout }: Props) {
  const classic = template === "Classic",
    compact = template === "Compact";
  const accent = classic ? "242424" : compact ? "244C96" : "116660";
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
      AlignmentType,
    } = await import("docx");
    const children = (layout ?? asRows(text, name === "Resume")).map((row) => {
      const { kind, align } = row,
        value = rowText(row);
      const title = kind === "name",
        section = kind === "section",
        project = kind === "project",
        link = kind === "link",
        small = kind === "contact" || link;
      const style = {
        font: classic ? "Georgia" : compact ? "Arial" : "Calibri",
        size: title
          ? compact
            ? 36
            : 46
          : section || project
            ? compact
              ? 21
              : 23
            : small
              ? 19
              : compact
                ? 20
                : 22,
        color:
          section || link
            ? accent
            : classic
              ? "242424"
              : small
                ? "435967"
                : "182D3A",
        bold: title || section || project || kind === "salutation",
      };
      const runs = row.runs.map(
        (r) =>
          new TextRun({
            ...style,
            font: r.font ?? style.font,
            size: r.size ? r.size * 2 : style.size,
            color: r.color?.slice(1) ?? style.color,
            bold: r.bold ?? style.bold,
            italics: r.italic,
            underline: r.underline ? {} : undefined,
            text: section ? r.text.toUpperCase() : r.text,
          }),
      );
      return new Paragraph({
        alignment:
          align === "justify"
            ? AlignmentType.JUSTIFIED
            : align
              ? align
              : classic && (title || small)
                ? AlignmentType.CENTER
                : AlignmentType.LEFT,
        heading: title
          ? HeadingLevel.TITLE
          : section
            ? HeadingLevel.HEADING_1
            : project
              ? HeadingLevel.HEADING_2
              : undefined,
        children:
          link && /^https?:\/\/\S+$/i.test(value)
            ? [new ExternalHyperlink({ link: value, children: runs })]
            : runs,
        bullet: kind === "bullet" ? { level: 0 } : undefined,
        indent: kind === "bullet" ? { left: 300, hanging: 250 } : undefined,
        keepNext: title || section || project || link,
        keepLines: small || kind === "bullet",
        widowControl: true,
        border:
          section && !compact
            ? {
                bottom: {
                  color: classic ? "515151" : "BCD6D4",
                  style: BorderStyle.SINGLE,
                  size: 6,
                  space: 3,
                },
              }
            : { bottom: { style: BorderStyle.NONE } },
        spacing: {
          before: section
            ? compact
              ? 90
              : 190
            : project
              ? compact
                ? 60
                : 120
              : 0,
          after: compact ? 35 : section ? 115 : name === "Resume" ? 65 : 175,
          line: compact ? 245 : 280,
        },
      });
    });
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
    target.innerHTML = renderToStaticMarkup(
      <Paper name={name} text={text} template={template} layout={layout} />,
    );
    document.body.append(target);
    try {
      window.print();
    } finally {
      target.remove();
    }
  }
  return (
    <>
      <button data-command="pdf" onClick={print}>{t("Print / PDF")}</button>
      <button data-command="docx" onClick={doc}>DOCX</button>
    </>
  );
}
