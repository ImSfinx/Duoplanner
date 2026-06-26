import { redirect } from "next/navigation";

import { loginWithUsername } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_NAME } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface LoginPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const params = (await searchParams) ?? {};
  const errorParam = params.error;
  const error = typeof errorParam === "string" ? decodeURIComponent(errorParam) : "";

  if (user) {
    redirect("/dashboard");
  }

  async function submitLogin(formData: FormData) {
    "use server";

    const username = String(formData.get("username") ?? "");
    const password = String(formData.get("password") ?? "");
    const result = await loginWithUsername(username, password);

    if (result.error) {
      redirect(`/login?error=${encodeURIComponent(result.error)}`);
    }
    redirect("/dashboard");
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(59,130,246,0.2),transparent_40%),radial-gradient(circle_at_85%_30%,rgba(168,85,247,0.16),transparent_45%)]" />
      <div className="absolute inset-0 bg-grid-mask" />
      <div className="relative z-10 w-full max-w-md space-y-4">
        <div className="text-center">
          <p className="text-xs uppercase tracking-[0.25em] text-zinc-500">Private workspace</p>
          <h1 className="mt-2 text-3xl font-semibold text-zinc-100">{APP_NAME}</h1>
        </div>
        <Card className="bg-zinc-950/70">
          <CardHeader>
            <CardTitle className="text-2xl">Welcome back</CardTitle>
            <CardDescription>Sign in with your DuoPlanner username and password.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" action={submitLogin}>
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input id="username" name="username" placeholder="kaspar" autoComplete="username" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" autoComplete="current-password" required />
              </div>
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              <Button type="submit" className="w-full">
                Login
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

