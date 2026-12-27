import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <ForgotPasswordForm />
      <p style={{ fontSize: "var(--size-label)", color: "var(--text-muted)", textAlign: "center" }}>
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </>
  );
}
