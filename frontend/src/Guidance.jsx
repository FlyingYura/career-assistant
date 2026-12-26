import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { Link } from "react-router-dom";
import { CircleHelp, X, ArrowRight } from "lucide-react";
import { guides, articles } from "./guides";
import { useText } from "./i18n";

export function HelpCenter({ start, open, run, state, busy }) {
  const [query, set] = useState("");
  const t = useText();
  const results = articles.filter((a) =>
    [a.page, a.title, a.body].some((s) =>
      t(s).toLowerCase().includes(query.toLowerCase()),
    ),
  );
  return (
    <div className="help-index">
      <div className="row">
        <Link to="/start" onClick={() => open("")}>
          {t("Set up your profile")} →
        </Link>
        {state.guidance?.dismissed && (
          <button
            disabled={busy}
            onClick={() =>
              run("guidance", {
                guidance: { ...state.guidance, dismissed: false },
              })
            }
          >
            {t("Restore checklist")}
          </button>
        )}
      </div>
      <input
        placeholder={t("Search help")}
        aria-label={t("Search help")}
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      {!query && (
        <div className="row">
          <button onClick={() => open("commands")}>
            {t("Universal search")}
          </button>
          <Link to="/documents" onClick={() => open("")}>
            {t("Edit résumé")}
          </Link>
          <button onClick={() => open("chat")}>{t("Ask Copilot")}</button>
        </div>
      )}
      {Object.entries(guides).map(([path, [page]]) => {
        const found = results.filter((a) => a.path === path);
        if (!found.length) return null;
        return (
          <details key={path + !!query} open={!!query}>
            <summary>{t(page)}</summary>
            {found.map((a) => (
              <div key={a.title}>
                <strong>{t(a.title)}</strong>
                <p>{t(a.body)}</p>
              </div>
            ))}
            <button onClick={() => start(path, found[0].index)}>
              {t("Show me how")} →
            </button>
          </details>
        );
      })}
      {!results.length && (
        <p role="status">
          {t("No results")}{" "}
          <button onClick={() => set("")}>{t("Reset")}</button>
        </p>
      )}
    </div>
  );
}

export function TourOffer({ path, userId, start }) {
  const t = useText();
  const key = "cc.guide." + userId + "." + path;
  const [hidden, hide] = useState(() => localStorage.getItem(key));
  function dismiss() {
    hide(true);
    localStorage.setItem(key, "1");
  }
  if (hidden || !guides[path]) return null;
  return (
    <div className="tour-offer">
      <button
        onClick={() => {
          dismiss();
          start(path);
        }}
      >
        <CircleHelp />
        {t("Quick tour")}
      </button>
      <button onClick={dismiss} aria-label={t("Dismiss tour")}>
        <X />
      </button>
    </div>
  );
}

export function Tour({ tour, close }) {
  const t = useText();
  const [index, set] = useState(tour.index);
  const [page, ...steps] = guides[tour.path];
  const [selector, title, body] = steps[index];
  const ref = useRef(null);
  const [rect, place] = useState(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    let current;
    const dialog = ref.current;
    function update() {
      const node = [...document.querySelectorAll(selector)].find(
        (n) => n.getClientRects().length,
      );
      if (!node) return;
      if (node !== current) {
        current = node;
        node.scrollIntoView({
          block: "center",
          inline: "nearest",
          behavior: "instant",
        });
      }
      const r = node.getBoundingClientRect();
      const w = window.innerWidth,
        h = window.innerHeight;
      const height = dialog.offsetHeight,
        width = dialog.offsetWidth;
      const left = Math.max(8, Math.min(w - width - 8, r.left));
      const top =
        r.bottom + height + 28 < h
          ? r.bottom + 16
          : r.top > height + 28
            ? r.top - height - 16
            : h - height - 12;
      place({
        left,
        top,
        x: r.left - 4,
        y: r.top - 4,
        w: r.width + 8,
        h: r.height + 8,
      });
    }
    place(null);
    const watch = new MutationObserver(update);
    const settle = setTimeout(update, 500);
    watch.observe(
      document.querySelector(tour.path === "search" ? ".commands" : "main"),
      { childList: true, subtree: true },
    );
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearTimeout(settle);
      watch.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [selector, index, tour.path]);
  const forward = () => (index === steps.length - 1 ? close() : set(index + 1));
  return (
    <dialog
      className="tour-card"
      ref={ref}
      aria-labelledby="tour-title"
      style={rect ? { left: rect.left, top: rect.top, margin: 0 } : {}}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "ArrowRight") forward();
        if (e.key === "ArrowLeft" && index) set(index - 1);
      }}
    >
      {rect && (
        <div
          className="tour-ring"
          style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        />
      )}
      <div aria-live="polite">
        <small>
          {t(page)} · {index + 1} / {steps.length}
        </small>
        <h3 id="tour-title">{t(title)}</h3>
        <p>{t(body)}</p>
      </div>
      <div className="row">
        <button onClick={close}>{t("Skip tour")}</button>
        {index > 0 && (
          <button onClick={() => set(index - 1)}>{t("Back")}</button>
        )}
        <button className="primary" onClick={forward}>
          {t(index === steps.length - 1 ? "Done" : "Next")} <ArrowRight />
        </button>
      </div>
    </dialog>
  );
}
