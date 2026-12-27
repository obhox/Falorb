"use client";

import { useState } from "react";
import { Button, Card, Icon, Input } from "@falorb/ui";
import { authClient } from "@/lib/auth-client";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "pending" | "sent" | "failed">("idle");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState("pending");
    const result = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setState(result.error ? "failed" : "sent");
  }

  return (
    <Card tone="panel" padding="var(--pad-panel)">
      <form onSubmit={submit} style={{ display: "grid", gap: "var(--space-7)" }}>
        <h2 style={{ fontSize: "var(--size-subtitle)" }}>Reset your password</h2>

        {state === "sent" ? (
          // The same words whether or not the address has an account.
          <p role="status">
            If that address has an account, a reset link is on its way. It works once and expires in
            an hour.
          </p>
        ) : (
          <>
            <Input
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
              placeholder="you@example.com"
              iconLeft={<Icon name="mail" size={14} />}
            />
            {state === "failed" && (
              <p role="alert" style={{ color: "var(--signal-down)" }}>
                That did not go through. Wait a minute and try again.
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth disabled={state === "pending"}>
              {state === "pending" ? "Sending" : "Send reset link"}
            </Button>
          </>
        )}
      </form>
    </Card>
  );
}
