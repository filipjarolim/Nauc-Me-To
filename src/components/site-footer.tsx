import Link from "next/link";

const LINKS = [
  { href: "/cenik", label: "Ceník" },
  { href: "/nastaveni", label: "Nastavení" },
  { href: "/privacy", label: "Soukromí" },
  { href: "/terms", label: "Podmínky" },
  { href: "/cookies", label: "Cookies" },
  { href: "/legal", label: "Právní informace" },
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/70 print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-5 gap-y-2 px-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </footer>
  );
}
