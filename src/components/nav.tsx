"use client";

import { useState } from "react";
import Link from "next/link";
import { CreditCard, LogOut, Settings } from "lucide-react";

import { signOut } from "@/app/auth/actions";
import { PaywallDialog } from "@/components/paywall-dialog";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { APP_NAME } from "@/lib/app";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

type NavProps = {
  email: string | null;
  isAdmin: boolean;
  isSubscribed: boolean;
  stripeReady: boolean;
};

function initials(email: string) {
  return email.slice(0, 2).toUpperCase();
}

export function Nav({
  email,
  isAdmin,
  isSubscribed,
  stripeReady,
}: NavProps) {
  const [paywallOpen, setPaywallOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-14 w-full min-w-0 max-w-6xl items-center justify-between gap-3 px-4 sm:px-5">
        <Link
          href={email ? "/dashboard" : "/"}
          className="font-heading text-[1.35rem] tracking-tight"
        >
          {APP_NAME}
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/cenik"
            className="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:inline"
          >
            Ceník
          </Link>
          {email ? (
            <>
              <Link
                href="/nastaveni"
                className="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:inline"
              >
                Nastavení
              </Link>
              {!isSubscribed || isAdmin ? (
                <button
                  type="button"
                  className={cn(buttonVariants())}
                  onClick={() => {
                    playSound("tick");
                    setPaywallOpen(true);
                  }}
                >
                  Pro
                </button>
              ) : null}

              <DropdownMenu>
                <DropdownMenuTrigger className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  <Avatar size="lg">
                    <AvatarFallback>{initials(email)}</AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{email}</DropdownMenuLabel>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem render={<Link href="/nastaveni" />}>
                      <Settings />
                      Nastavení
                    </DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/cenik" />}>
                      <CreditCard />
                      Ceník
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        void signOut();
                      }}
                    >
                      <LogOut />
                      Odhlásit se
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
            >
              Přihlásit se
            </Link>
          )}

          <SoundToggle />
          <ThemeToggle />
        </div>
      </div>

      <PaywallDialog
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        stripeReady={stripeReady}
        signedIn={Boolean(email)}
      />
    </header>
  );
}
