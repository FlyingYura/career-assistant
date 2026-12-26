import { useId, useRef } from "react";
import { Info } from "lucide-react";
import { guides } from "./guides";
import { useText } from "./i18n";

export function Hint({ path, step = 1 }) {
  const t = useText();
  const id = useId(),
    tip = useRef(null);
  const [, title, body] = guides[path][step];
  return (
    <span className="help-hint">
      <button
        type="button"
        aria-label={t("Help")}
        aria-describedby={id}
        title={t(title)}
        popoverTarget={id}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const style = tip.current.style;
          style.left =
            Math.max(10, Math.min(window.innerWidth - 340, r.left)) + "px";
          style.top =
            r.bottom + 180 < window.innerHeight ? r.bottom + 6 + "px" : "auto";
          style.bottom =
            style.top === "auto"
              ? window.innerHeight - r.top + 6 + "px"
              : "auto";
        }}
      >
        <Info size={16} />
      </button>
      <span id={id} ref={tip} popover="auto">
        {t(body)}
      </span>
    </span>
  );
}
