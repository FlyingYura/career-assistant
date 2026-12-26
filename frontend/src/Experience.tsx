import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Check, Moon, Sun, Monitor, Palette } from "lucide-react";
import { useText } from "./i18n";

const accents = {
  Mint: ["#65efda", "#006b60"],
  Ice: ["#87c9ff", "#145ca2"],
  Iris: ["#c3aaff", "#6c3eb7"],
  Amber: ["#ffc37b", "#914800"],
};
type Prefs = {
  theme: "dark" | "light" | "system";
  accent: keyof typeof accents;
  intensity: number;
  reduce: boolean;
  ascii: boolean;
  contrast: boolean;
  mono: boolean;
};
const defaults: Prefs = {
  theme: "dark",
  accent: "Mint",
  intensity: 70,
  reduce: false,
  ascii: true,
  contrast: false,
  mono: false,
};
export const Motion = createContext({
  power: 0.7,
  ascii: true,
  color: "#65efda",
});
export const useMotion = () => useContext(Motion);
function useMedia(query: string) {
  const [matches, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const update = () => set(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}
export function useAppearance() {
  const [prefs, set] = useState<Prefs>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("cc.appearance") || "null");
      return {
        ...defaults,
        theme: localStorage.theme === "light" ? "light" : "dark",
        ...saved,
      };
    } catch {
      return defaults;
    }
  });
  const systemLight = useMedia("(prefers-color-scheme: light)");
  const systemReduce = useMedia("(prefers-reduced-motion: reduce)");
  const light =
    prefs.theme === "system" ? systemLight : prefs.theme === "light";
  const power = prefs.reduce || systemReduce ? 0 : prefs.intensity / 100;
  const color = (accents[prefs.accent] ?? accents.Mint)[light ? 1 : 0];
  function update(patch: Partial<Prefs>) {
    const next = { ...prefs, ...patch };
    set(next);
    try {
      localStorage.setItem("cc.appearance", JSON.stringify(next));
    } catch {
      /* keep tab preferences */
    }
  }
  return { prefs, light, power, color, systemReduce, update };
}
export function Appearance({
  settings,
}: {
  settings: ReturnType<typeof useAppearance>;
}) {
  const t = useText(),
    { prefs, update, systemReduce, light } = settings;
  return (
    <section className="appearance" aria-labelledby="appearance-title">
      <h3 id="appearance-title">
        <Palette />
        {t("Appearance")}
      </h3>
      <div className="theme-options">
        {(["dark", "light", "system"] as const).map((mode, i) => {
          const Icon = [Moon, Sun, Monitor][i];
          return (
            <button
              key={mode}
              aria-pressed={prefs.theme === mode}
              onClick={() => update({ theme: mode })}
            >
              <Icon />
              {t(["Dark", "Light", "System"][i])}
            </button>
          );
        })}
      </div>
      <div className="row spread">
        <small>{t("Accent color")}</small>
        <div className="row swatches">
          {(Object.keys(accents) as (keyof typeof accents)[]).map((name) => (
            <button
              key={name}
              aria-label={t(name)}
              title={t(name)}
              aria-pressed={prefs.accent === name}
              style={{ background: accents[name][light ? 1 : 0] }}
              onClick={() => update({ accent: name })}
            >
              {prefs.accent === name && <Check />}
            </button>
          ))}
        </div>
      </div>
      <label>
        <span className="row spread">
          {t("Animation intensity")}
          <b>{prefs.reduce || systemReduce ? 0 : prefs.intensity}%</b>
        </span>
        <input
          type="range"
          aria-label={t("Animation intensity")}
          min="0"
          max="100"
          step="5"
          value={prefs.intensity}
          disabled={prefs.reduce || systemReduce}
          onChange={(e) => update({ intensity: +e.target.value })}
        />
      </label>
      {(["reduce", "ascii", "contrast", "mono"] as const).map((key, i) => (
        <label key={key} className="check">
          <input
            type="checkbox"
            checked={prefs[key] || (key === "reduce" && systemReduce)}
            disabled={key === "reduce" && systemReduce}
            onChange={(e) => update({ [key]: e.target.checked })}
          />
          {t(
            [
              "Reduce motion",
              "ASCII particles",
              "High contrast",
              "Monospace interface",
            ][i],
          )}
        </label>
      ))}
      {systemReduce && (
        <small>{t("Reduced motion is enabled on this device.")}</small>
      )}
    </section>
  );
}

export function useInteractions(
  path: string,
  ready: boolean,
  power: number,
  panel: string,
) {
  const shell = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const previousPath = useRef(path);
  useLayoutEffect(() => {
    const node = shell.current;
    if (!node || !ready) return;
    const main = node.querySelector("main");
    if (path !== previousPath.current) {
      previousPath.current = path;
      main?.focus({ preventScroll: true });
    }
    if (!power || path !== "/") return;
    const h = main?.querySelector("h1");
    if (!h) return;
    const title = h.firstChild?.textContent || "";
    const glyphs = "01{}<>/+#*";
    let frame = 0;
    const start = performance.now();
    function decode(now: number) {
      if (!h) return;
      const n = Math.floor(
        ((now - start) / (200 + 260 * power)) * title.length,
      );
      if (n >= title.length) {
        h.removeAttribute("data-decode");
        return;
      }
      h.dataset.decode =
        title.slice(0, n) +
        title
          .slice(n)
          .replace(
            /\S/g,
            () => glyphs[Math.floor(Math.random() * glyphs.length)],
          );
      frame = requestAnimationFrame(decode);
    }
    frame = requestAnimationFrame(decode);
    return () => {
      cancelAnimationFrame(frame);
      h.removeAttribute("data-decode");
    };
  }, [path, ready, power]);
  useLayoutEffect(() => {
    if (!panel) return;
    const modal = dialog.current;
    if (!modal) return;
    if (!returnFocus.current)
      returnFocus.current = document.activeElement as HTMLElement;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const siblings = Array.from(
      shell.current!.querySelectorAll<HTMLElement>(
        ":scope > header,:scope > main,:scope > .skip-link",
      ),
    );
    siblings.forEach((el) => (el.inert = true));
    const initial =
      modal.querySelector<HTMLElement>(
        ["settings", "personalization", "help"].includes(panel)
          ? "button"
          : "input:not([disabled]), textarea",
      ) ?? modal.querySelector<HTMLElement>("button");
    initial?.focus({ preventScroll: true });
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const items = Array.from(
        modal!.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]",
        ),
      ).filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
      if (!items.length) return;
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === items.length - 1)) {
        e.preventDefault();
        items[e.shiftKey ? items.length - 1 : 0].focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      document.body.style.overflow = before;
      siblings.forEach((el) => (el.inert = false));
      returnFocus.current?.focus({ preventScroll: true });
      returnFocus.current = null;
    };
  }, [panel]);
  useEffect(() => {
    const root = shell.current;
    if (!root || !power || !matchMedia("(pointer:fine)").matches) return;
    let current: HTMLElement | null = null;
    function release() {
      current?.style.removeProperty("translate");
      current = null;
    }
    function move(e: PointerEvent) {
      if (!(e.target instanceof Element) || e.pointerType !== "mouse") return;
      const zone = e.target.closest<HTMLElement>(".stats a,.overview>.panel");
      if (zone) {
        const r = zone.getBoundingClientRect();
        zone.style.setProperty("--mx", e.clientX - r.left + "px");
        zone.style.setProperty("--my", e.clientY - r.top + "px");
      }
      const button = e.target.closest<HTMLElement>(
        ".hero-copy button,.bar .assistant",
      );
      if (button !== current) release();
      if (button) {
        current = button;
        const r = button.getBoundingClientRect();
        button.style.translate = [
          (e.clientX - r.left) / r.width - 0.5,
          (e.clientY - r.top) / r.height - 0.5,
        ]
          .map((v) => v * 4 * power + "px")
          .join(" ");
      }
    }
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", release);
    return () => {
      release();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", release);
    };
  }, [power]);
  return { shell, dialog };
}
export function Skeleton() {
  const t = useText();
  return (
    <div className="skeleton" role="status" aria-label={t("Loading workspace")}>
      <div />
      <div />
      <div />
      <div />
      <div />
    </div>
  );
}
