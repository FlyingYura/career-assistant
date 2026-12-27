import { useText } from "./i18n";
import type { Workspace } from "./model";
import "./repository.css";

const tiers = [
  "",
  "README mention",
  "Dependency",
  "Import or file",
  "Implementation",
  "Multiple implementations",
];
export function RepositoryEvidence({
  project,
}: {
  project: Workspace["projects"][number];
}) {
  const t = useText();
  const { skills = [], files = [], edges = [] } = project;
  const urls = new Map(files.map((f) => [f.path, f.url]));
  const link = (path: string) =>
    urls.has(path) ? (
      <a href={urls.get(path)} target="_blank" rel="noreferrer">
        {path}
      </a>
    ) : (
      <span>{path}</span>
    );
  return (
    <section className="repo-analysis">
      <header>
        <strong>{t("Skill evidence")}</strong>
        <small>
          {files.length} / {project.eligible} {t("eligible files scanned")}
        </small>
      </header>
      <p>
        {t(
          "These levels describe repository evidence. Confirm your own contribution separately.",
        )}
      </p>
      {skills.map((skill) => (
        <details key={skill.label}>
          <summary>
            <b>{skill.label}</b>
            <span>{t(tiers[skill.level])}</span>
            <span className="repo-meter" aria-hidden="true">
              {tiers.slice(1).map((tier, i) => (
                <i key={tier} data-on={i < skill.level} />
              ))}
            </span>
          </summary>
          {skill.sources.map((s) => (
            <a
              className="repo-source"
              href={s.url}
              target="_blank"
              rel="noreferrer"
              key={s.path + s.kind}
            >
              {s.path}
              {s.line > 0 &&
                (s.path.endsWith(".ipynb") ? " · " + t("Cell") + " " : ":") +
                  s.line}{" "}
              · {t(s.kind)} ↗
            </a>
          ))}
        </details>
      ))}
      <details>
        <summary>
          <b>{t("Architecture")}</b>
          <span>{edges.length}</span>
        </summary>
        {!edges.length && (
          <p>{t("No direct connections found in scanned files.")}</p>
        )}
        {edges.map((edge, i) => (
          <div className="repo-edge" key={i}>
            {link(edge.source)}
            <small>{t(edge.kind)} →</small>
            {edge.kind === "defines table" ? (
              <span>{edge.target}</span>
            ) : (
              link(edge.target)
            )}
          </div>
        ))}
      </details>
      <details>
        <summary>
          <b>{t("File outline")}</b>
          <span>{files.length}</span>
        </summary>
        {files.map((file) => (
          <div className="repo-file" key={file.path}>
            {link(file.path)}{" "}
            {file.partial && <small>{t("Partial scan")}</small>}
            {file.cells != null && (
              <small>
                {" "}
                · {file.cells} {t("code cells")}
              </small>
            )}
            {file.symbols.map((s, i) => (
              <a
                key={i}
                className="repo-source"
                href={file.url + (file.cells != null ? "" : "#L" + s.line)}
                target="_blank"
                rel="noreferrer"
              >
                {file.cells != null ? t("Cell") + " " : "L"}
                {s.line} · {t(s.kind)} · {s.name}
              </a>
            ))}
          </div>
        ))}
      </details>
    </section>
  );
}
