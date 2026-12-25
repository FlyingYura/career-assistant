import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CircleHelp,
  LogOut,
  Palette,
  Settings,
  UserRound,
  ArrowUpRight,
  Search,
  Terminal,
  FileText,
} from "lucide-react";
import { useText } from "./i18n";

export function Account({ user, profile, open, panel, logout, closeNav }) {
  const t = useText();
  const [expanded, show] = useState(false);
  const box = useRef(null),
    trigger = useRef(null);
  const location = useLocation();
  const name =
    profile?.name?.trim() ||
    user.displayName ||
    user.email?.split("@")[0] ||
    t("Profile");
  const initials = name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
  function focusItem(index) {
    const items = box.current?.querySelectorAll(".account-list :is(button,a)");
    if (items?.length) items[(index + items.length) % items.length].focus();
  }
  useEffect(() => {
    show(false);
  }, [location, panel]);
  useEffect(() => {
    if (!expanded) return;
    function outside(e) {
      if (!box.current?.contains(e.target)) show(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [expanded]);
  function launch(id) {
    trigger.current.focus();
    show(false);
    open(id);
  }
  return (
    <div
      ref={box}
      className="account"
      onKeyDown={(e) => {
        if (e.key === "Escape" && expanded) {
          show(false);
          trigger.current.focus();
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        const items = Array.from(
          box.current.querySelectorAll(".account-list :is(button,a)"),
        );
        const i = items.indexOf(e.target);
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? -1
              : e.key === "ArrowDown"
                ? i + 1
                : i < 0
                  ? -1
                  : i - 1;
        closeNav();
        show(true);
        requestAnimationFrame(() => focusItem(next));
      }}
    >
      <button
        className="account-trigger"
        ref={trigger}
        aria-expanded={expanded}
        aria-controls={expanded ? "account-list" : undefined}
        aria-label={t("Account menu")}
        title={t("Account menu")}
        onClick={() => {
          closeNav();
          show(!expanded);
        }}
      >
        <span aria-hidden="true">{initials || <UserRound />}</span>
      </button>
      {expanded && (
        <div id="account-list" className="account-list">
          <div className="account-identity">
            <span aria-hidden="true">{initials || <UserRound />}</span>
            <div>
              <strong>{name}</strong>
              {user.email && <small>{user.email}</small>}
            </div>
          </div>
          <div className="account-group">
            <button onClick={() => launch("personalization")}>
              <Palette />
              {t("Personalization")}
            </button>
            <Link to="/profile" onClick={() => show(false)}>
              <UserRound />
              {t("Profile")}
            </Link>
            <button onClick={() => launch("settings")}>
              <Settings />
              {t("Settings")}
            </button>
          </div>
          <div className="account-group">
            <button onClick={() => launch("help")}>
              <CircleHelp />
              {t("Help")}
            </button>
            <button
              onClick={() => {
                show(false);
                logout();
              }}
            >
              <LogOut />
              {t("Sign out")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Help({ open }) {
  const t = useText();
  return (
    <div className="quick-help">
      <button onClick={() => open("commands")}>
        <Search />
        {t("Search commands or roles")}
        <kbd>
          {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>
      <Link to="/profile?setup" onClick={() => open("")}>
        <UserRound />
        {t("Set up your profile")}
        <ArrowUpRight />
      </Link>
      <Link to="/documents" onClick={() => open("")}>
        <FileText />
        {t("Edit résumé")}
        <ArrowUpRight />
      </Link>
      <button onClick={() => open("chat")}>
        <Terminal />
        {t("Ask Copilot")}
        <ArrowUpRight />
      </button>
    </div>
  );
}
