"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function signInAction(previousState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password", email };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const wrongLogin = error.status === 400;
    return { error: wrongLogin ? "Email or password is wrong" : "Could not sign in. Check your connection and try again", email };
  }

  redirect("/overview");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function forgotPasswordAction(previousState: unknown, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || !email.includes("@")) {
    return { error: "Enter the email you sign in with", email, sent: false };
  }

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? `http://${requestHeaders.get("host")}`;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
  });
  if (error) {
    return { error: "Could not send the link. Wait a minute and try again", email, sent: false };
  }

  return { error: "", email, sent: true };
}

export async function resetPasswordAction(previousState: unknown, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 8) {
    return { passwordError: "Use 8 characters or more", confirmError: "", error: "" };
  }
  if (password !== confirmPassword) {
    return { passwordError: "", confirmError: "Passwords do not match", error: "" };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { passwordError: "", confirmError: "", error: "Could not save the password. Request a new reset link and try again" };
  }

  redirect("/overview");
}
