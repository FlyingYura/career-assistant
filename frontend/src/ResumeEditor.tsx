import { useState } from "react";
import { ArrowUp, ArrowDown, History, Plus } from "lucide-react";
import { useText } from "./i18n";
import { Preview } from "./Export";
import type { Template, ResumeData } from "./model";
import "./professional.css";

export function ResumeEditor({
  doc,
  text,
  set,
  template,
  style,
  load,
}: {
  doc: ResumeData;
  text: string;
  set: (text: string) => void;
  template: Template;
  style: (template: Template) => void;
  load: (text: string, template: Template) => void;
}) {
  const t = useText();
  const [section, title] = useState("");
  const [wide, expand] = useState(false);
  const [first, ...sections] = text.split(/(?=^##\s+)/m);
  const versions = doc.versions ?? [];
  function move(i: number, dir: number) {
    const j = i + dir;
    [sections[i], sections[j]] = [sections[j], sections[i]];
    set([first, ...sections].map((s) => s.trimEnd()).join("\n\n"));
  }
  return (
    <section className="studio">
      <div className="row spread">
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
        {text.trim() && (
          <button aria-pressed={wide} onClick={() => expand(!wide)}>
            {t(wide ? "Back to editor" : "Full preview")}
          </button>
        )}
        <small>
          {text.trim() ? text.trim().split(/\s+/).length : 0} {t("words")} ·{" "}
          {text.length}/40000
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
                <button onClick={() => load(v.text, v.template)}>
                  {t("Load into editor")}
                </button>
              </div>
            ))
            .reverse()}
        </details>
      )}
      <div className={wide && text.trim() ? "studio-grid wide" : "studio-grid"}>
        <div hidden={wide && !!text.trim()}>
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
        {text.trim() ? (
          <Preview text={text} template={template} />
        ) : (
          <div className="panel">
            {t(
              "Start with your name, then add sections using ## and bullets using -.",
            )}
          </div>
        )}
      </div>
    </section>
  );
}
