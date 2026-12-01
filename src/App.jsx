import { useCallback, useEffect, useMemo, useState } from "react";
import {
  base44,
  goGoogleLogin,
  isExternalHost,
  APP_HOST,
  redirectToCanonical,
  logout,
} from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AgentHelp from "@/components/AgentHelp";
import { Check, Copy, Link2, LogOut, RefreshCw, X } from "lucide-react";

const Claim = base44.entities.Claim;
const TTL_MS = 48 * 60 * 60 * 1000;

function statusLabel(s) {
  return (
    {
      pending: "pending — unsigned",
      signed: "signed — countersigned",
      rejected: "rejected — stays fake",
      expired: "expired — stays fake",
    }[s] || s
  );
}

function statusShape(s) {
  return (
    {
      pending: "○",
      signed: "●",
      rejected: "✕",
      expired: "–",
    }[s] || "·"
  );
}

export default function App() {
  const external = isExternalHost();

  const [user, setUser] = useState(null);
  const [claims, setClaims] = useState([]);
  const [body, setBody] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authOtp, setAuthOtp] = useState("");
  const [authMode, setAuthMode] = useState("signin"); // signin | signup | otp
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authHint, setAuthHint] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get("inbox") === "1") return "inbox";
      return "all";
    } catch {
      return "all";
    }
  });
  const [highlightId, setHighlightId] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("claim") || "";
    } catch {
      return "";
    }
  });
  const [copiedId, setCopiedId] = useState("");

  const email = (user?.email || "").toLowerCase();

  useEffect(() => {
    if (external) redirectToCanonical();
  }, [external]);

  useEffect(() => {
    if (window.location.pathname === "/login") {
      window.location.replace("/" + window.location.search);
    }
  }, []);

  const load = useCallback(async () => {
    setError("");
    try {
      const me = await base44.auth.me().catch(() => null);
      setUser(me);
      if (me) {
        const expireRes = await base44.functions
          .invoke("expireUnsigned", {})
          .catch(() => null);
        const n = expireRes?.data?.expired ?? expireRes?.expired;
        if (typeof n === "number" && n > 0) {
          setToast(`Expired ${n} stale claim${n === 1 ? "" : "s"} (Base44 function).`);
          window.setTimeout(() => setToast(""), 5000);
        }
      }
      const list = await Claim.list("-created_date");
      setClaims(list || []);
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (external) return;
    load();
  }, [load, external]);

  useEffect(() => {
    if (external || !user) return;
    const offs = [];
    try {
      if (Claim.subscribe) offs.push(Claim.subscribe(() => load()));
    } catch {
      /* optional */
    }
    return () => offs.forEach((fn) => typeof fn === "function" && fn());
  }, [load, external, user]);

  const inboxCount = useMemo(
    () =>
      claims.filter(
        (c) => c.status === "pending" && c.reviewer_email === email,
      ).length,
    [claims, email],
  );

  const visible = useMemo(() => {
    let list = claims;
    if (filter === "mine") {
      list = claims.filter(
        (c) => c.claimer_email === email || c.reviewer_email === email,
      );
    } else if (filter === "inbox") {
      list = claims.filter(
        (c) => c.status === "pending" && c.reviewer_email === email,
      );
    } else if (filter !== "all") {
      list = claims.filter((c) => c.status === filter);
    }
    if (highlightId) {
      list = [...list].sort((a, b) => {
        if (a.id === highlightId) return -1;
        if (b.id === highlightId) return 1;
        return 0;
      });
    }
    return list;
  }, [claims, filter, email, highlightId]);

  const authFail = (err) => {
    const msg = String(err?.message || err?.data?.message || err);
    if (/domain is not valid/i.test(msg)) {
      return `Base44 rejected this host for auth. Use ${APP_HOST}.`;
    }
    return msg;
  };

  const loginPassword = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setError("");
    setAuthHint("");
    try {
      await base44.auth.loginViaEmailPassword(
        authEmail.trim(),
        authPassword,
      );
      await load();
    } catch (err) {
      setError(authFail(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const createAccount = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setError("");
    setAuthHint("");
    try {
      await base44.auth.register({
        email: authEmail.trim(),
        password: authPassword,
      });
      setAuthMode("otp");
      setAuthHint("Check your email for a 6-digit code.");
    } catch (err) {
      setError(authFail(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setError("");
    setAuthHint("");
    try {
      await base44.auth.verifyOtp({
        email: authEmail.trim(),
        otpCode: authOtp.trim(),
      });
      await base44.auth.loginViaEmailPassword(
        authEmail.trim(),
        authPassword,
      );
      setAuthMode("signin");
      setAuthOtp("");
      await load();
    } catch (err) {
      setError(authFail(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const resendOtp = async () => {
    setAuthBusy(true);
    setError("");
    try {
      await base44.auth.resendOtp(authEmail.trim());
      setAuthHint("New code sent — check your inbox.");
    } catch (err) {
      setError(authFail(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const postClaim = async (e) => {
    e.preventDefault();
    if (!email || !body.trim() || !reviewer.trim()) return;
    const to = reviewer.trim().toLowerCase();
    if (to === email) {
      setError("Name someone else to countersign — you can’t sign your own claim.");
      return;
    }
    setError("");
    const created = await Claim.create({
      body: body.trim(),
      claimer_email: email,
      reviewer_email: to,
      status: "pending",
      note: "",
      expires_at: new Date(Date.now() + TTL_MS).toISOString(),
    });
    setBody("");
    setReviewer("");
    setHighlightId(created?.id || "");
    await load();
  };

  const sign = async (claim) => {
    if (claim.reviewer_email !== email || claim.status !== "pending") return;
    await Claim.update(claim.id, { status: "signed", note: "" });
    setHighlightId(claim.id);
    await load();
  };

  const reject = async (claim) => {
    if (claim.reviewer_email !== email || claim.status !== "pending") return;
    await Claim.update(claim.id, {
      status: "rejected",
      note: "Rejected by reviewer",
    });
    await load();
  };

  const copyReviewLink = async (claim) => {
    const url = `${APP_HOST}/?inbox=1&claim=${encodeURIComponent(claim.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(claim.id);
      window.setTimeout(() => setCopiedId(""), 2000);
    } catch {
      setError("Could not copy link — select and copy from the address bar after opening inbox.");
    }
  };

  if (external) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0d0c0b] px-6 text-[#f0ede6]">
        <h1 className="font-mono text-2xl tracking-tight">
          countersign<span className="text-[#4a4844]">.</span>
        </h1>
        <p className="max-w-sm text-center text-sm text-[#888480]">
          Opening the Base44 host so Google sign-in works…
        </p>
        <Button type="button" onClick={redirectToCanonical}>
          Continue to Countersign
        </Button>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#0d0c0b] px-6 text-[#f0ede6]">
        <h1 className="font-mono text-2xl tracking-tight">
          countersign<span className="text-[#4a4844]">.</span>
        </h1>
        <p className="max-w-sm text-center text-sm text-[#888480]">
          A claim is gray until a named person countersigns. Reject or expire —
          it stays fake.
        </p>

        <ol className="w-full max-w-xs space-y-1 rounded-lg border border-[#252320] bg-[#141312] px-3 py-3 font-mono text-[0.72rem] text-[#888480]">
          <li>1. Sign in (Google or email)</li>
          <li>2. Post a claim naming a reviewer</li>
          <li>3. They open inbox → Countersign</li>
          <li>4. Wall flips live — or 48h expire</li>
        </ol>

        <Button
          type="button"
          onClick={goGoogleLogin}
          className="w-full max-w-xs focus-visible:ring-2 focus-visible:ring-[#c4a882]"
        >
          Continue with Google
        </Button>

        <button
          type="button"
          className="font-mono text-[0.72rem] text-[#888480] underline-offset-2 hover:text-[#c4a882] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4a882]"
          onClick={() => {
            setShowEmailAuth((v) => !v);
            setError("");
          }}
        >
          {showEmailAuth ? "Hide email sign-in" : "Use email instead (2-account demos)"}
        </button>

        {showEmailAuth && (
          <>
            {authMode !== "otp" && (
              <div className="flex w-full max-w-xs gap-2" role="tablist" aria-label="Email auth mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signin"}
                  onClick={() => {
                    setAuthMode("signin");
                    setError("");
                    setAuthHint("");
                  }}
                  className={`flex-1 rounded-md border px-2 py-1.5 font-mono text-[0.72rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4a882] ${
                    authMode === "signin"
                      ? "border-[#c4a882] text-[#c4a882]"
                      : "border-[#252320] text-[#888480]"
                  }`}
                >
                  sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signup"}
                  onClick={() => {
                    setAuthMode("signup");
                    setError("");
                    setAuthHint("");
                  }}
                  className={`flex-1 rounded-md border px-2 py-1.5 font-mono text-[0.72rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4a882] ${
                    authMode === "signup"
                      ? "border-[#c4a882] text-[#c4a882]"
                      : "border-[#252320] text-[#888480]"
                  }`}
                >
                  create account
                </button>
              </div>
            )}

            {authMode === "otp" ? (
              <form onSubmit={verifyOtp} className="w-full max-w-xs space-y-2">
                <p className="text-center text-xs text-[#888480]">
                  Code sent to <span className="text-[#c4a882]">{authEmail}</span>
                </p>
                <label htmlFor="auth-otp" className="sr-only">
                  One-time code
                </label>
                <Input
                  id="auth-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  placeholder="6-digit code"
                  value={authOtp}
                  onChange={(e) => setAuthOtp(e.target.value)}
                />
                <Button type="submit" disabled={authBusy} className="w-full">
                  {authBusy ? "Verifying…" : "Verify & sign in"}
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={authBusy}
                    onClick={resendOtp}
                    className="flex-1"
                  >
                    Resend code
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={authBusy}
                    onClick={() => {
                      setAuthMode("signup");
                      setAuthOtp("");
                      setError("");
                      setAuthHint("");
                    }}
                    className="flex-1"
                  >
                    Back
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={authMode === "signup" ? createAccount : loginPassword}
                className="w-full max-w-xs space-y-2"
              >
                <label htmlFor="auth-email" className="sr-only">
                  Email
                </label>
                <Input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                />
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <Input
                  id="auth-password"
                  type="password"
                  required
                  autoComplete={
                    authMode === "signup" ? "new-password" : "current-password"
                  }
                  placeholder="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                />
                <Button type="submit" disabled={authBusy} className="w-full">
                  {authBusy
                    ? authMode === "signup"
                      ? "Creating…"
                      : "Signing in…"
                    : authMode === "signup"
                      ? "Create account"
                      : "Sign in with email"}
                </Button>
              </form>
            )}
          </>
        )}

        {authHint && (
          <p className="max-w-xs text-center text-sm text-[#c4a882]" role="status">
            {authHint}
          </p>
        )}
        {error && (
          <p className="max-w-xs text-center text-sm text-red-300" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0c0b] text-[#f0ede6]">
      <header className="border-b border-[#252320] px-6 py-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <h1 className="font-mono text-lg tracking-tight">
              countersign<span className="text-[#4a4844]">.</span>
            </h1>
            <p className="text-xs text-[#888480]">{email}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" onClick={load} aria-label="Refresh claims">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              onClick={() => logout()}
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-8 px-6 py-8">
        <section
          className="rounded-xl border border-[#252320] bg-[#141312] p-4"
          aria-labelledby="demo-heading"
        >
          <h2
            id="demo-heading"
            className="font-mono text-xs uppercase tracking-widest text-[#c4a882]"
          >
            60-second demo
          </h2>
          <p className="mt-2 text-sm text-[#f0ede6]">
            Need two accounts. Post a claim naming the other email → they open{" "}
            <strong className="font-medium text-[#c4a882]">my inbox</strong> →
            Countersign. Pending stays gray; signed stamps live. You can&apos;t
            countersign yourself.
          </p>
          <ol className="mt-2 space-y-0.5 font-mono text-[0.72rem] text-[#888480]">
            <li>post → inbox → countersign → wall updates</li>
            <li>stale pending auto-expire via Base44 function (48h)</li>
          </ol>
        </section>

        {toast && (
          <p
            className="rounded-lg border border-[#3a4a3a] bg-[#142014] px-3 py-2 text-sm text-[#9ebe9e]"
            role="status"
          >
            {toast}
          </p>
        )}

        {error && (
          <p
            className="rounded-lg border border-red-900/40 bg-red-950/20 px-3 py-2 text-sm text-red-200"
            role="alert"
          >
            {error}
          </p>
        )}

        <form
          onSubmit={postClaim}
          className="space-y-2 rounded-xl border border-[#252320] bg-[#141312] p-4"
        >
          <h2 className="font-mono text-xs uppercase tracking-widest text-[#888480]">
            New claim
          </h2>
          <label htmlFor="claim-body" className="sr-only">
            Claim text
          </label>
          <Input
            id="claim-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="I shipped X / paid Y / fixed Z"
            required
          />
          <label htmlFor="claim-reviewer" className="sr-only">
            Reviewer email
          </label>
          <Input
            id="claim-reviewer"
            type="email"
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
            placeholder="reviewer email (must countersign — not you)"
            required
          />
          <Button type="submit" className="w-full focus-visible:ring-2 focus-visible:ring-[#c4a882]">
            Post — stays gray until they sign
          </Button>
          <p className="text-[11px] text-[#888480]">
            Pending claims expire after 48 hours. Self-countersign is blocked.
          </p>
        </form>

        <div
          className="flex flex-wrap gap-2"
          role="toolbar"
          aria-label="Filter claims"
        >
          {[
            ["all", "all"],
            ["inbox", "my inbox"],
            ["mine", "involves me"],
            ["pending", "pending"],
            ["signed", "signed"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={`rounded-md border px-2.5 py-1 font-mono text-[0.72rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c4a882] ${
                filter === id
                  ? "border-[#c4a882] text-[#c4a882]"
                  : "border-[#252320] text-[#888480]"
              }`}
            >
              {label}
              {id === "inbox" && inboxCount > 0 ? (
                <span
                  className="ml-1 inline-flex min-w-[1.1rem] justify-center rounded-sm bg-[#c4a882] px-1 font-sans text-[0.65rem] font-bold text-[#0d0c0b]"
                  aria-label={`${inboxCount} pending for you`}
                >
                  {inboxCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-sm text-[#888480]">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-[#888480]">
            Nothing here yet. Post a claim or switch filters.
          </p>
        ) : (
          <ul className="divide-y divide-[#252320] border-y border-[#252320]">
            {visible.map((c) => {
              const pendingForMe =
                c.status === "pending" && c.reviewer_email === email;
              const isMine = c.claimer_email === email;
              const highlighted = c.id === highlightId;
              const tone =
                c.status === "signed"
                  ? "border-l-[#6b9e6b]"
                  : c.status === "pending"
                    ? "border-l-[#4a4844]"
                    : "border-l-[#5c3a3a]";
              return (
                <li
                  key={c.id}
                  id={`claim-${c.id}`}
                  className={`relative border-l-2 py-4 pl-4 ${tone} ${
                    c.status === "pending" ? "opacity-80" : ""
                  } ${highlighted ? "bg-[#1a1917]/40" : ""} ${
                    c.status === "signed" ? "claim-signed" : ""
                  }`}
                >
                  {c.status === "signed" && (
                    <span
                      className="claim-stamp"
                      aria-hidden="true"
                    >
                      COUNTERSIGNED
                    </span>
                  )}
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p
                      className={`pr-16 text-[0.95rem] ${
                        c.status === "signed"
                          ? "text-[#f0ede6]"
                          : "text-[#888480]"
                      }`}
                    >
                      {c.body}
                    </p>
                    <span
                      className="inline-flex items-center gap-1.5 font-mono text-[0.68rem] text-[#888480]"
                      title={statusLabel(c.status)}
                    >
                      <span aria-hidden="true">{statusShape(c.status)}</span>
                      <span>{statusLabel(c.status)}</span>
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[0.68rem] text-[#5c5854]">
                    {c.claimer_email} → {c.reviewer_email}
                    {c.expires_at && c.status === "pending"
                      ? ` · expires ${new Date(c.expires_at).toLocaleString()}`
                      : ""}
                  </p>
                  {c.note && (
                    <p className="mt-1 text-xs text-[#888480]">{c.note}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pendingForMe && (
                      <>
                        <Button
                          type="button"
                          onClick={() => sign(c)}
                          className="!bg-[#6b9e6b] !text-[#0d0c0b] hover:!bg-[#7aaf7a] focus-visible:ring-2 focus-visible:ring-[#9ebe9e]"
                          aria-label={`Countersign claim: ${c.body}`}
                        >
                          <Check className="h-4 w-4" aria-hidden />
                          Countersign
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => reject(c)}
                          aria-label={`Reject claim: ${c.body}`}
                        >
                          <X className="h-4 w-4" aria-hidden />
                          Reject
                        </Button>
                      </>
                    )}
                    {isMine && c.status === "pending" && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => copyReviewLink(c)}
                        aria-label="Copy reviewer inbox link"
                      >
                        {copiedId === c.id ? (
                          <Copy className="h-4 w-4" aria-hidden />
                        ) : (
                          <Link2 className="h-4 w-4" aria-hidden />
                        )}
                        {copiedId === c.id ? "Copied" : "Ask reviewer link"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <AgentHelp />
    </div>
  );
}
