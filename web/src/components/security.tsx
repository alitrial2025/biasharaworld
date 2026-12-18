"use client";
import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
export function Authenticator({
  challenge = false,
  done,
  exit,
}: {
  challenge?: boolean;
  done: () => Promise<void>;
  exit?: () => Promise<void>;
}) {
  const [enrol, setEnrol] = useState<{ id: string; secret: string }>(),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  async function run(code?: string) {
    wait(true);
    report("");
    try {
      const mfa = supabase().auth.mfa;
      if (!code) {
        const listed = await mfa.listFactors();
        if (listed.error) throw listed.error;
        for (const f of listed.data.all)
          if (f.status === "unverified" && f.friendly_name === "BiasharaOS")
            await mfa.unenroll({ factorId: f.id });
        const result = await mfa.enroll({
          factorType: "totp",
          friendlyName: "BiasharaOS",
        });
        if (result.error) throw result.error;
        setEnrol({ id: result.data.id, secret: result.data.totp.secret });
        return;
      }
      const id = enrol?.id ?? (await mfa.listFactors()).data?.totp[0]?.id;
      if (!id) throw Error("No authenticator found. Sign in again.");
      const { error } = await mfa.challengeAndVerify({ factorId: id, code });
      if (error) throw error;
      setEnrol(undefined);
      await done();
    } catch (e) {
      report(e instanceof Error ? e.message : "Try the latest code.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="hub-card">
      <h2>{challenge ? "Verify your sign-in" : "Protect your account"}</h2>
      {enrol && (
        <>
          <p>
            Add this private setup key in your authenticator app. Keep an
            encrypted backup in case you lose your phone.
          </p>
          <code>{enrol.secret}</code>
        </>
      )}
      {challenge || enrol ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(String(new FormData(e.currentTarget).get("code")));
          }}
        >
          <label>
            Six-digit authenticator code
            <input
              required
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
            />
          </label>
          <button disabled={busy}>Verify code</button>
        </form>
      ) : (
        <>
          <p>Require a code from your authenticator app when you sign in.</p>
          <button disabled={busy} onClick={() => run()}>
            Set up two-step verification
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {exit && (
        <>
          <Link href="/contact">Lost your authenticator? Get help</Link>
          <button
            className="soft"
            disabled={busy}
            onClick={() => exit().catch((e) => report(e.message))}
          >
            Sign out
          </button>
        </>
      )}
    </section>
  );
}
