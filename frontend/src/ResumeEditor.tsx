import { useState, useMemo, lazy, Suspense } from "react";
import {
  ArrowUp,
  ArrowDown,
  History,
  Plus,
  CodeXml,
  Eye,
  PenLine,
} from "lucide-react";
import { useText } from "./i18n";
import { Preview, asRows } from "./Export";
import type { ResumeRow } from "./model";
const RichResume = lazy(() => import("./RichResume"));
import type { Template, ResumeData } from "./model";
import "./professional.css";

export function ResumeEditor({
  doc,
  layout,
  edit,
  text,
  set,
  template,
  style,
  load,
}: {
  doc: ResumeData;
  layout: ResumeRow[] | null;
  edit: (rows: ResumeRow[]) => void;
  text: string;
  set: (text: string) => void;
  template: Template;
  style: (template: Template) => void;
  load: (text: string, template: Template, layout?: ResumeRow[] | null) => void;
}) {
  const t = useText();
  const [section, title] = useState("");
  const [wide, expand] = useState(false);
  const [source, showSource] = useState(false);
  const rows = useMemo(() => layout ?? asRows(text), [layout, text]);
  const [first, ...sections] = text.split(/(?=^##\s+)/m);
  const versions = doc.versions ?? [];
  function move(i: number, dir: number) {
    const j = i + dir;
    [sections[i], sections[j]] = [sections[j], sections[i]];
    set([first, ...sections].map((s) => s.trimEnd()).join("\n\n"));
  }
  return (
    <section className="studio">
      <div className="row editor-options">
        <div className="row" role="group" aria-label={t("Template")}>
          {(["Modern", "Classic", "Compact"] as const).map((name) => (
            <button
              key={name}
              aria-pressed={template === name}
              onClick={() => style(name)}
            >
              {t(name)}
            </button>
          ))}
        </div>
        {!wide && (
          <button aria-pressed={source} onClick={() => showSource(!source)}>
            <CodeXml />
            {t("Source text")}
          </button>
        )}
        {text.trim() && (
          <button aria-pressed={wide} onClick={() => expand(!wide)}>
            {wide ? <PenLine /> : <Eye />}
            {t(wide ? "Back to editor" : "Full preview")}
          </button>
        )}
        <small>
          {rows.reduce(
            (n, row) =>
              n +
              (row.runs
                .map((r) => r.text)
                .join("")
                .match(/\S+/g)?.length ?? 0),
            0,
          )}{" "}
          {t("words")}
          {text.length > 36000 && " · " + text.length + "/40000"}
        </small>
      </div>
      {versions.length > 0 && (
        <details className="versions panel">
          <summary>
            <History size={16} /> {t("Version history")} · {versions.length}
          </summary>
          {versions
            .map((v, i) => (
              <div key={i} className="row spread">
                <span>
                  v{i + 1} / {t(v.template)} ·{" "}
                  {v.saved ? new Date(v.saved).toLocaleString() : t("Original")}
                </span>
                <button onClick={() => load(v.text, v.template, v.layout)}>
                  {t("Load into editor")}
                </button>
              </div>
            ))
            .reverse()}
        </details>
      )}
      <div className={wide || !source ? "studio-grid wide" : "studio-grid"}>
        <div hidden={wide || !source}>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              if (section.trim()) {
                set(text.trimEnd() + "\n\n## " + section.trim() + "\n");
                title("");
              }
            }}
          >
            <input
              value={section}
              placeholder={t("Section title")}
              aria-label={t("Section title")}
              onChange={(e) => title(e.target.value)}
              maxLength={80}
            />
            <button disabled={!section.trim() || !text.trim()}>
              <Plus size={16} />
              {t("Add section")}
            </button>
          </form>
          {sections.length > 1 && (
            <details className="section-order">
              <summary>{t("Reorder sections")}</summary>
              {sections.map((s, i) => (
                <div key={i} className="row">
                  <span>{s.split("\n")[0].slice(3)}</span>
                  <button
                    type="button"
                    aria-label={t("Move up")}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={t("Move down")}
                    disabled={i === sections.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              ))}
            </details>
          )}
          <small>{t("Changing a source line can reset its formatting.")}</small>
          <label>
            {t("Final version")}
            <textarea
              maxLength={40000}
              rows={22}
              placeholder={
                "Your name\nname@example.com\n\n## Experience\n### Role · Company\n- ...\n\n## Education\n"
              }
              value={text}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        </div>
        <div hidden={wide}>
          <Suspense fallback={<p role="status">{t("Loading editor…")}</p>}>
            {typeof window === "undefined" ? (
              <Preview text={text} template={template} layout={layout} />
            ) : (
              <RichResume rows={rows} template={template} edit={edit} />
            )}
          </Suspense>
        </div>
        {wide && <Preview text={text} template={template} layout={layout} />}
      </div>
    </section>
  );
}
