import { signInAsAdmin } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminSignIn({
  passwordRequired,
  variant = "default",
}: {
  passwordRequired: boolean;
  variant?: "default" | "outline";
}) {
  return (
    <form action={signInAsAdmin} className="grid gap-3">
      {passwordRequired ? (
        <div className="grid gap-1.5">
          <Label htmlFor="admin-password">Admin heslo</Label>
          <Input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
      ) : null}
      <Button type="submit" variant={variant} size="lg">
        Pokračovat
      </Button>
    </form>
  );
}
