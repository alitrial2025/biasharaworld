"use client";
import { T, LocalButton, LocalInput } from "@/components/locale";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  Globe,
  Store,
  WalletCards,
} from "lucide-react";
import {
  Brand,
  Button,
  Field,
  IconBox,
  SelectField,
  useToast,
} from "@/components/ui";
import { useDemo } from "@/lib/store";
import { customerReturn } from "@/lib/storefront";
import "./onboarding.css";
import { industries } from "@/lib/industries";
import {
  planDestination,
  subscriptionPlanId,
  subscriptionPlan,
} from "@/lib/subscription-plans";
import { supabase } from "@/lib/supabase";

export function AuthPage({
  mode,
  plan,
  next,
  industry,
}: {
  mode: "login" | "signup" | "forgot";
  plan?: string;
  industry?: string;
  next?: string;
}) {
  const [show, setShow] = useState(false);
  const [success, setSuccess] = useState(false);
  const router = useRouter();
  const { store } = useDemo();
  const toast = useToast();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [notice, setNotice] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  async function resend() {
    if (submitting.current || !confirmEmail) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase().auth.resend({
        type: "signup",
        email: confirmEmail,
        options: {
          emailRedirectTo: location.origin + "/auth/callback" + nextQuery,
        },
      });
      if (error) throw error;
      setNotice(
        "If your account needs confirmation, a new link is on its way.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const destination = customerReturn(next);
  const isCustomer = Boolean(
    destination && !destination.startsWith("/dashboard/"),
  );
  const preferred = destination ? undefined : subscriptionPlanId(plan);
  const chosen = destination
    ? undefined
    : industries.find((i) => i.id === industry);
  const params = new URLSearchParams();
  if (destination) params.set("next", destination);
  if (preferred) params.set("plan", preferred);
  if (chosen) params.set("industry", chosen.id);
  const nextQuery = params.size ? "?" + params.toString() : "";
  function afterLogin() {
    if(store.gate===423)return "/dashboard/centre";
    if (destination) return destination;
    return store.workspace
      ? planDestination(true, preferred)
      : "/onboarding" + nextQuery;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim();
    submitting.current = true;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const client = supabase();
      if (mode === "forgot") {
        const callback = new URL("/auth/callback", location.origin);
        callback.searchParams.set("intent", "recovery");
        if (destination) callback.searchParams.set("next", destination);
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: callback.href,
        });
        if (error) throw error;
        setSuccess(true);
        return;
      }
      const password = String(data.get("password") || "");
      if (mode === "signup") {
        const name = String(data.get("name") || "").trim();
        const business = String(data.get("business") || "").trim();
        if (!name || (!isCustomer && !business))
          throw new Error("Enter a name in each required field.");
        const { data: result, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: location.origin + "/auth/callback" + nextQuery,
            data: {
              name,
              business,
              preferredPlan: preferred,
              industry: chosen?.id,
            },
          },
        });
        if (error) throw error;
        if (!result.session) {
          setConfirmEmail(email);
          return;
        }
        store.session(result.user?.id || "");
        await store.hydrate();
        router.push(afterLogin());
      } else {
        const { data: result, error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error?.code === "email_not_confirmed") {
          setConfirmEmail(email);
          return;
        }
        if (error) throw error;
        store.session(result.user.id);
        await store.hydrate();
        if (!destination && !preferred) toast("Welcome back");
        router.push(afterLogin());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="auth-page">
      <aside className="auth-visual">
        <Image
          src="/images/shop.webp"
          alt="Shopkeeper looking at her phone in a Kenyan grocery store"
          fill
          priority
          sizes="50vw"
        />
        <div className="auth-scrim" />
        <Brand light />
        <div className="auth-story">
          <h2>
            <T>Your business,</T>
            <br />
            <em>
              <T>all together.</T>
            </em>
          </h2>
        </div>
      </aside>
      <section className="auth-form-area">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <Link href="/" className="back-link">
          <ArrowLeft size={15} />
          <T>Back to home</T>
        </Link>
        <div className="auth-form-wrap">
          {error && (
            <p role="alert" className="operation-error">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="auth-demo-note">
              {notice}
            </p>
          )}
          <T>
            {confirmEmail ? (
              <>
                <IconBox icon={CheckCircle2} />
                <h1>Check your email</h1>
                <p>
                  Open the confirmation link sent to{" "}
                  <strong className="account-email">{confirmEmail}</strong> in
                  this browser. Already confirmed? Sign in to continue.
                </p>
                <div className="button-row">
                  <Button disabled={busy} onClick={resend}>
                    Resend confirmation
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setConfirmEmail("");
                      setNotice("");
                      setError("");
                    }}
                  >
                    Change email
                  </Button>
                </div>
                <Link
                  className="text-link"
                  href={"/login" + nextQuery}
                  onClick={() => {
                    setConfirmEmail("");
                    setNotice("");
                    setError("");
                  }}
                >
                  Back to sign in
                </Link>
              </>
            ) : mode === "forgot" ? (
              <>
                <IconBox icon={success ? CheckCircle2 : ShieldCheck} />
                <h1>
                  <T>
                    {success ? "Check your email." : "Let’s get you back in."}
                  </T>
                </h1>
                <p>
                  <T>
                    {success
                      ? "If an account exists for this address, you will receive an email with a secure reset link."
                      : "Enter the email address you use for BiasharaOS."}
                  </T>
                </p>

                <T>
                  {success ? (
                    <Button href={"/login" + nextQuery} arrow>
                      <T>Back to sign in</T>
                    </Button>
                  ) : (
                    <form onSubmit={submit}>
                      <Field
                        label="Email address"
                        type="email"
                        name="email"
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                      />
                      <Button type="submit" disabled={busy} arrow>
                        <T>
                          {busy ? "Sending reset link…" : "Send reset link"}
                        </T>
                      </Button>
                    </form>
                  )}
                </T>
              </>
            ) : (
              <>
                <h1>
                  <T>
                    {mode === "signup" ? "Create your account" : "Welcome back"}
                  </T>
                </h1>
                <p>
                  <T>
                    {mode === "signup"
                      ? isCustomer
                        ? "Use your email to create an account."
                        : "First, create your login. Next, choose your industry and see your workspace."
                      : "Log in to BiasharaOS."}
                  </T>
                </p>

                <T>
                  {mode === "signup" && chosen && (
                    <p className="selected-plan">
                      <Store size={17} />
                      {chosen.label} · You can change this next.
                    </p>
                  )}
                  {mode === "signup" && preferred && (
                    <div className="selected-plan">
                      <Sparkles size={17} />
                      <span>
                        <T>Exploring the</T>{" "}
                        <strong>
                          <T>{subscriptionPlan(preferred).label}</T>
                        </strong>{" "}
                        <T>plan</T>
                      </span>
                      <Link href="/pricing">
                        <T>Change</T>
                      </Link>
                    </div>
                  )}
                </T>

                <form onSubmit={submit}>
                  {mode === "signup" && !isCustomer && (
                    <div className="account-steps">
                      <b>01 Account</b>
                      <span>02 Business</span>
                      <span>03 Setup</span>
                    </div>
                  )}
                  <T>
                    {mode === "signup" && (
                      <div className="form-grid">
                        <Field
                          label="Your name"
                          name="name"
                          placeholder="Wanjiku Njeri"
                          maxLength={200}
                          required
                          autoComplete="name"
                        />
                        {!isCustomer && (
                          <Field
                            label="Business name"
                            name="business"
                            placeholder="Your business name"
                            maxLength={200}
                            required
                            autoComplete="organization"
                          />
                        )}
                      </div>
                    )}
                  </T>

                  <Field
                    label="Email address"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                  />
                  <div className="field">
                    <div className="label-row">
                      <label htmlFor="password">
                        <T>Password</T>
                      </label>

                      <T>
                        {mode === "login" && (
                          <Link href={"/forgot-password" + nextQuery}>
                            <T>Forgot password?</T>
                          </Link>
                        )}
                      </T>
                    </div>
                    <div className="password-input">
                      <LocalInput
                        id="password"
                        className="input"
                        name="password"
                        type={show ? "text" : "password"}
                        minLength={mode === "signup" ? 8 : undefined}
                        required
                        placeholder={
                          mode === "signup"
                            ? "At least 8 characters"
                            : "Enter your password"
                        }
                        autoComplete={
                          mode === "signup"
                            ? "new-password"
                            : "current-password"
                        }
                      />
                      <LocalButton
                        type="button"
                        aria-label={show ? "Hide password" : "Show password"}
                        onClick={() => setShow(!show)}
                      >
                        <T>{show ? <EyeOff size={18} /> : <Eye size={18} />}</T>
                      </LocalButton>
                    </div>
                  </div>

                  <T>
                    {mode === "signup" && (
                      <label className="checkbox-label">
                        <LocalInput type="checkbox" required />

                        <span>
                          <T>I agree to the</T>{" "}
                          <Link href="/terms" target="_blank">
                            <T>preview terms</T>
                          </Link>{" "}
                          <T>and</T>{" "}
                          <Link href="/privacy" target="_blank">
                            <T>privacy policy</T>
                          </Link>
                          <T>.</T>
                        </span>
                      </label>
                    )}
                  </T>

                  <Button type="submit" disabled={busy} arrow>
                    <T>
                      {mode === "signup"
                        ? isCustomer
                          ? "Create customer account"
                          : "Create workspace"
                        : isCustomer
                          ? destination.startsWith("/portal/")
                            ? "Return to portal"
                            : "Return to shop"
                          : "Continue to workspace"}
                    </T>
                  </Button>
                </form>
                <p className="auth-switch">
                  <T>
                    {mode === "signup"
                      ? "Already exploring BiasharaOS?"
                      : "New around here?"}
                  </T>{" "}
                  <T> </T>
                  <Link
                    href={
                      (mode === "signup" ? "/login" : "/signup") + nextQuery
                    }
                  >
                    <T>{mode === "signup" ? "Log in" : "Get started"}</T>
                  </Link>
                </p>
              </>
            )}
          </T>

          {mode === "signup" && !isCustomer && !confirmEmail && (
            <div className="auth-demo-note">
              <ShieldCheck size={15} />
              <p>
                <T>
                  You can explore your workspace before verifying your identity
                  or setting up payments.
                </T>
              </p>
            </div>
          )}
        </div>
        <div className="auth-bottom">
          <span>
            <T>©</T> <T>{new Date().getFullYear()}</T> <T>BiasharaOS</T>
          </span>
          <Link href="/help">
            <T>Need a little help?</T>
          </Link>
        </div>
      </section>
    </main>
  );
}

export function PasswordResetPage({ next }: { next?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const destination = customerReturn(next);
  const nextQuery = destination
    ? "?next=" + encodeURIComponent(destination)
    : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    setBusy(true);
    setError("");
    try {
      if (password !== data.get("confirm"))
        throw new Error("Passwords do not match.");
      const { error } = await supabase().auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not update your password. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main-content" className="auth-page">
      <section className="auth-form-area">
        <div className="auth-form-wrap">
          <Brand />
          <h1>{done ? "Password updated" : "Choose a new password"}</h1>
          {error && (
            <p role="alert" className="operation-error">
              {error}
            </p>
          )}
          {done ? (
            <Button href={destination || "/dashboard"}>
              {destination ? "Continue" : "Open workspace"}
            </Button>
          ) : (
            <>
              <form onSubmit={submit}>
                <Field
                  label="New password"
                  name="password"
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
                <Field
                  label="Confirm password"
                  name="confirm"
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving password…" : "Save password"}
                </Button>
              </form>
              <p>
                <Link href={"/forgot-password" + nextQuery}>
                  Request a new reset link
                </Link>
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

export function OnboardingPage({
  plan,
  next,
  industry,
}: {
  plan?: string;
  industry?: string;
  next?: string;
}) {
  const { store } = useDemo();
  const router = useRouter();
  const [error, setError] = useState("");
  const [profile, setProfile] = useState({
    business: "",
    type: "",
    location: "",
  });
  const [account, setAccount] = useState<{
    id: string;
    name: string;
    plan?: string;
  }>();
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);
  const type = industries.find((item) => item.id === profile.type);
  const requested = customerReturn(next);
  const destination = requested.startsWith("/dashboard/") ? requested : "";
  const preferred = subscriptionPlanId(plan);
  const finish = destination || planDestination(true, preferred);
  const selectedIndustry = industries.find((i) => i.id === industry)?.id;
  useEffect(() => {
    if (!store.ready || submitted.current) return;
    if (!store.authenticated) {
      router.replace(
        "/login" +
          (destination
            ? "?next=" + encodeURIComponent(destination)
            : preferred
              ? "?plan=" + preferred
              : selectedIndustry
                ? "?industry=" + selectedIndustry
                : ""),
      );
      return;
    }
    if (store.workspace) {
      router.replace(finish);
      return;
    }
    let active = true;
    void supabase()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user;
        if (!user || !active) return;
        const meta = user.user_metadata;
        let draft: Partial<typeof profile> = {};
        try {
          draft =
            JSON.parse(
              sessionStorage.getItem("biashara.onboarding." + user.id) || "{}",
            ) || {};
        } catch {
          /* Storage can be disabled. */
        }
        const text = (value: unknown) =>
          typeof value === "string" ? value.slice(0, 200) : "";
        setProfile({
          business:
            typeof draft.business === "string"
              ? text(draft.business)
              : text(meta.business),
          location: text(draft.location),
          type:
            industries.find((i) => i.id === draft.type)?.id ||
            selectedIndustry ||
            industries.find((i) => i.id === meta.industry)?.id ||
            "",
        });
        setAccount({
          id: user.id,
          name: text(meta.name).trim() || user.email?.split("@")[0] || "Owner",
          plan: meta.preferredPlan,
        });
      })
      .catch(() => {
        if (active)
          setError("Could not load your account. Please sign in again.");
      });
    return () => {
      active = false;
    };
  }, [
    store.ready,
    store.authenticated,
    store.workspace,
    router,
    destination,
    preferred,
    finish,
    selectedIndustry,
  ]);
  function edit(changes: Partial<typeof profile>) {
    const draft = { ...profile, ...changes };
    setProfile(draft);
    if (account)
      try {
        sessionStorage.setItem(
          "biashara.onboarding." + account.id,
          JSON.stringify(draft),
        );
      } catch {
        /* Current tab stays usable. */
      }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || submitted.current || store.workspace || store.error) return;
    const business = profile.business.trim(),
      location = profile.location.trim();
    if (!business || !location || !type) {
      setError("Enter your business name, industry and location.");
      return;
    }
    submitted.current = true;
    setSaving(true);
    setError("");
    try {
      await store.createBusiness({
        business,
        location,
        type: type.id,
        name: account.name,
      });
      try {
        sessionStorage.removeItem("biashara.onboarding." + account.id);
      } catch {
        /* Storage is optional. */
      }
      router.replace(
        destination ||
          planDestination(true, preferred || subscriptionPlanId(account.plan)),
      );
    } catch (e) {
      setError(
        store.error
          ? ""
          : e instanceof Error
            ? e.message
            : "Could not save your business.",
      );
      submitted.current = false;
      setSaving(false);
    }
  }
  return (
    <main id="main-content" className="business-welcome">
      <header>
        <Brand />
        <Link href="/help">Get help</Link>
      </header>
      <div className="welcome-layout">
        <section className="welcome-form">
          <div className="account-steps">
            <span>
              <CheckCircle2 size={15} /> Account
            </span>
            <b>02 Business</b>
            <span>03 Setup</span>
          </div>
          <h1>Tell us about your business.</h1>
          <p>
            Choose the work you do most. You can change your industry later in
            Settings.
          </p>
          {error && (
            <p role="alert" className="operation-error">
              {error}
            </p>
          )}
          {store.error && !saving && (
            <p role="alert" className="operation-error">
              {store.error}{" "}
              <Button variant="secondary" onClick={() => void store.hydrate()}>
                Retry
              </Button>
            </p>
          )}
          {!account ? (
            <p role="status">Opening your account…</p>
          ) : (
            <form onSubmit={submit}>
              <Field
                label="Business name"
                name="business"
                required
                maxLength={200}
                autoComplete="organization"
                value={profile.business}
                onChange={(e) => edit({ business: e.target.value })}
              />
              <SelectField
                label="Business type"
                name="type"
                value={profile.type}
                required
                onChange={(type) => edit({ type })}
              >
                <option value="" disabled>
                  Choose your business type
                </option>
                {industries.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </SelectField>
              <Field
                label="Location"
                name="location"
                required
                maxLength={200}
                placeholder="Town or county"
                autoComplete="address-level2"
                value={profile.location}
                onChange={(e) => edit({ location: e.target.value })}
              />
              <Button
                type="submit"
                disabled={saving || store.busy || !!store.error}
                arrow
              >
                {saving ? "Creating workspace…" : "Open workspace"}
              </Button>
            </form>
          )}
        </section>
        <aside className="welcome-preview" aria-live="polite">
          <span className="welcome-kicker">Your workspace</span>
          <h2>{profile.business.trim() || "Make it yours"}</h2>
          <p>
            {type?.label ||
              "Select an industry for a personalised setup guide."}
          </p>
          <div className="welcome-tasks">
            <div>
              <Store />
              <span>
                <strong>{type?.firstTask.title || "Your first task"}</strong>
                <small>
                  {type?.firstTask.detail ||
                    "Start with tools that fit your daily work."}
                </small>
              </span>
            </div>
            <div>
              <ShieldCheck />
              <span>
                <strong>Merchant verification</strong>
                <small>
                  Verify your identity before publishing. Registered entities
                  also need company review.
                </small>
              </span>
            </div>
            <div>
              <Globe />
              <span>
                <strong>
                  {type
                    ? type.siteKind === "website"
                      ? "Business website"
                      : "Online shop"
                    : "Your public page"}
                </strong>
                <small>
                  {type?.siteKind === "website"
                    ? "Showcase your work and share contact or booking links."
                    : "Choose your design and publish when you’re ready."}
                </small>
              </span>
            </div>
            {type?.siteKind === "shop" && (
              <div>
                <WalletCards />
                <span>
                  <strong>Get paid</strong>
                  <small>Choose how customers pay for delivered orders.</small>
                </span>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
