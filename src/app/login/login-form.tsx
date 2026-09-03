"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { playSound } from "@/lib/sounds";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [message, setMessage] = useState<string | null>(() => {
    const error = searchParams.get("error");
    if (error === "auth") {
      return "Přihlášení se nepovedlo.";
    }
    if (error === "admin") {
      return "Špatné heslo.";
    }
    if (error === "admin-disabled") {
      return "Admin přihlášení je vypnuté.";
    }
    return null;
  });
  const [sent, setSent] = useState(false);

  const nextPath = searchParams.get("next") ?? "/dashboard";

  function redirectUrl() {
    const origin = window.location.origin;
    const params = new URLSearchParams({ next: nextPath });
    return `${origin}/auth/callback?${params.toString()}`;
  }

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createClient();

    if (!supabase) {
      setMessage("Doplň Supabase klíče do .env.local.");
      return;
    }

    setPending("email");
    setMessage(null);

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectUrl() },
    });

    setPending(null);

    if (error) {
      playSound("wrong");
      setMessage(error.message);
      return;
    }

    playSound("success");
    setSent(true);
  }

  async function signInWithGoogle() {
    const supabase = createClient();

    if (!supabase) {
      setMessage("Doplň Supabase klíče do .env.local.");
      return;
    }

    setPending("google");
    setMessage(null);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl() },
    });

    if (error) {
      setPending(null);
      playSound("wrong");
      setMessage(error.message);
    }
  }

  return (
    <div className="grid gap-4">
      {sent ? (
        <p className="fx-in text-sm">Odkaz je na {email}.</p>
      ) : (
        <form className="grid gap-3" onSubmit={sendMagicLink}>
          <div className="grid gap-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              placeholder="ty@skola.cz"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <Button type="submit" size="lg" disabled={pending !== null}>
            {pending === "email" ? "Odesílám…" : "Poslat odkaz"}
          </Button>
        </form>
      )}

      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={pending !== null}
        onClick={() => void signInWithGoogle()}
      >
        {pending === "google" ? "Přesměrovávám…" : "Google"}
      </Button>

      {message ? (
        <p className="text-sm text-destructive" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
