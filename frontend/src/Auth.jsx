import { useEffect, useState } from "react";
import {
  GithubAuthProvider,
  getAdditionalUserInfo,
  linkWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ArrowRight, Terminal } from "lucide-react";
import Orbit from "./Orbit";
import App from "./App";
import { auth } from "./firebase";
import "./auth.css";

const labels = {
  login: "Sign in",
  register: "Create account",
  reset: "Reset password",
};
const errors = {
  "auth/account-exists-with-different-credential":
    "Use the original sign-in method for this email.",
  "auth/invalid-credential": "Check your email and password and try again.",
  "auth/email-already-in-use":
    "This email already has an account. Try signing in.",
  "auth/weak-password":
    "Choose a stronger password with at least six characters.",
  "auth/network-request-failed":
    "Check your internet connection and try again.",
  "auth/too-many-requests": "Too many attempts. Please try again later.",
  "auth/popup-blocked": "Allow pop-ups for this site and try again.",
  "auth/unauthorized-domain":
    "Add this domain in Firebase Authentication settings.",
  "auth/operation-not-allowed":
    "Enable this sign-in method in Firebase Authentication.",
  "auth/configuration-not-found":
    "Check your Firebase Authentication provider settings.",
  "auth/popup-closed-by-user": "The sign-in window was closed.",
};
export function githubError(error) {
  const code = error.code;
  const messages = {
    "auth/account-exists-with-different-credential":
      "Sign in using your existing method, then open Settings and choose Link GitHub.",
    "auth/credential-already-in-use":
      "This GitHub account belongs to a different workspace. Sign out and continue with GitHub to access it.",
    "auth/email-already-in-use":
      "This email belongs to another account. Sign in to that account before linking GitHub.",
    "auth/invalid-credential":
      "Firebase rejected the GitHub sign-in. Check the GitHub client ID and secret in Firebase Authentication.",
    "auth/requires-recent-login": "Sign in again before linking GitHub.",
  };
  const reason =
    messages[code] || errors[code] || "GitHub sign-in failed. Please retry.";
  return /^auth\/[a-z-]+$/.test(code) ? reason + " (" + code + ")" : reason;
}

function GithubLink({ user, t, onLinked }) {
  const [linked, setLinked] = useState(
    user.providerData.some((p) => p.providerId === "github.com"),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function link() {
    setPending(true);
    setError("");
    try {
      const result = await linkWithPopup(user, new GithubAuthProvider());
      onLinked(result.user);
      setLinked(true);
    } catch (e) {
      setError(githubError(e));
    } finally {
      setPending(false);
    }
  }
  if (linked) return <small role="status">✓ {t("GitHub linked")}</small>;
  return (
    <>
      <button disabled={pending} onClick={link}>
        {t("Link GitHub")}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function Login({ rejected }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    rejected ? "The server rejected your session. Please sign in again." : "",
  );
  function change(value) {
    setMode(value);
    setMessage("");
    setPassword("");
  }
  async function submit(provider) {
    setMessage("");
    setBusy(true);
    try {
      if (provider) {
        const result = await signInWithPopup(auth, provider);
        if (getAdditionalUserInfo(result)?.isNewUser)
          window.location.hash = "/start";
      } else if (mode === "reset") {
        await sendPasswordResetEmail(auth, email.trim());
        change("login");
        setMessage(
          "If this account exists, check your inbox for a reset link.",
        );
      } else if (mode === "register") {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
        window.location.hash = "/start";
      } else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      setMessage(
        provider instanceof GithubAuthProvider
          ? githubError(e)
          : errors[e.code] ||
              "Sign-in failed. Try again or choose another method.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="shell access">
      <div className="access-art">
        <Orbit light={false} />
      </div>
      <section>
        <div className="row access-brand">
          <Terminal /> Career Copilot
        </div>
        <h1>{labels[mode]}</h1>
        <div role="status">
          {busy ? "Waiting for authentication…" : message}
        </div>
        <fieldset disabled={busy}>
          {mode !== "reset" && (
            <>
              <button onClick={() => submit(new GithubAuthProvider())}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.49c-2.23.49-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.65-.89-3.65-3.96 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.7 7.7 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.08-1.87 3.75-3.66 3.95.29.25.54.74.54 1.49v2.19c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
                </svg>
                Continue with GitHub
              </button>
              <button onClick={() => submit(new GoogleAuthProvider())}>
                <strong aria-hidden="true">G</strong> Continue with Google
              </button>
              <div className="access-divider">or</div>
            </>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {mode !== "reset" && (
              <label>
                Password
                <input
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "register" ? 6 : undefined}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            <button className="primary">
              {busy
                ? "Please wait…"
                : mode === "reset"
                  ? "Send reset link"
                  : labels[mode]}{" "}
              <ArrowRight size={17} />
            </button>
          </form>
          <div className="row spread">
            <button
              className="access-link"
              onClick={() => change(mode === "login" ? "register" : "login")}
            >
              {mode === "login" ? "Create account" : "Back to sign in"}
            </button>
            {mode === "login" && (
              <button className="access-link" onClick={() => change("reset")}>
                Forgot password?
              </button>
            )}
          </div>
        </fieldset>
      </section>
    </main>
  );
}

function Workspace({ user }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <App user={user} logout={() => signOut(auth)} GithubLink={GithubLink} />
    </QueryClientProvider>
  );
}

export default function Auth() {
  const [user, setUser] = useState(undefined);
  const [rejected, setRejected] = useState(false);
  useEffect(() => {
    const reject = () => setRejected(true);
    window.addEventListener("copilot:session-rejected", reject);
    const unsubscribe = onAuthStateChanged(auth, (value) => {
      if (value) setRejected(false);
      setUser(value);
    });
    return () => {
      unsubscribe();
      window.removeEventListener("copilot:session-rejected", reject);
    };
  }, []);
  if (user === undefined) return <main className="shell access">Loading…</main>;
  return user ? (
    <Workspace key={user.uid} user={user} />
  ) : (
    <Login rejected={rejected} />
  );
}
