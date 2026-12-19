import { useState } from "react";
import { Loader2, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";

export function AuthCard() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      if (isSignUp) {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });
        if (signUpError) throw signUpError;

        setMessage(
          signUpData.session
            ? "Your account is ready. You are signed in."
            : "Your account has been created. Check your email for the confirmation link, then log in.",
        );
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-border bg-card/70 p-6 backdrop-blur-sm sm:p-8">
      <div className="mb-6 text-center">
        <h3 className="font-display text-2xl font-bold">
          {isSignUp ? "Create your account" : "Welcome back"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {isSignUp
            ? "Sign up to save and access your cloned voices anytime."
            : "Log in to load your saved English & Tamil voices."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {isSignUp && (
          <div className="space-y-2">
            <Label htmlFor="full-name">Your Name</Label>
            <Input
              id="full-name"
              required
              placeholder="e.g. pabblo_the_great"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="auth-email">Email</Label>
          <Input
            id="auth-email"
            type="email"
            required
            placeholder="pabblo@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="auth-password">Password</Label>
          <Input
            id="auth-password"
            type="password"
            required
            minLength={6}
            placeholder="Minimum 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {message && <p className="text-sm text-primary">{message}</p>}

        <Button type="submit" variant="glow" size="lg" className="w-full rounded-full" disabled={loading}>
          {loading ? <Loader2 className="animate-spin" /> : isSignUp ? <UserPlus /> : <LogIn />}
          {isSignUp ? "Create Account" : "Log In"}
        </Button>
      </form>

      <div className="mt-6 text-center text-sm text-muted-foreground">
        {isSignUp ? "Already have an account?" : "New to Vocal Oli?"}{" "}
        <button
          type="button"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError("");
            setMessage("");
          }}
          className="font-medium text-primary hover:underline"
        >
          {isSignUp ? "Log in" : "Create an account"}
        </button>
      </div>
    </div>
  );
}
