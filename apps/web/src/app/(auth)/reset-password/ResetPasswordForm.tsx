"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, Icon, Input } from "@falorb/ui";
import { authClient } from "@/lib/auth-client";

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setPending(true);
    setError(null);
    const result = await authClient.resetPassword({ newPassword: password, token });
    setPending(false);
    if (result.error) setError(result.error.message ?? "That link could not be used.");
    else setDone(true);
  }

  return (
    <Card tone="panel" padding="var(--pad-panel)">
      <form onSubmit={submit} style={{ display: "grid", gap: "var(--space-7)" }}>
        <h2 style={{ fontSize: "var(--size-subtitle)" }}>Choose a new password</h2>

        {done ? (
          <p role="status">
            Your password is changed. <Link href="/sign-in">Sign in</Link> with the new one.
          </p>
        ) : !token ? (
          <p role="alert">
            This link is missing or has expired. <Link href="/forgot-password">Ask for a new one</Link>.
          </p>
        ) : (
          <>
            <Input
              label="New password"
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={10}
              value={password}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              hint="At least 10 characters."
              iconLeft={<Icon name="lock" size={14} />}
            />
            {error && (
              <p role="alert" style={{ color: "var(--signal-down)" }}>
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth disabled={pending}>
              {pending ? "Saving" : "Set password"}
            </Button>
          </>
        )}
      </form>
    </Card>
  );
}
