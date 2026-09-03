# NaučMěTo

Webová aplikace pro studenty: nahraješ studijní materiál (PDF, slajdy, skripta) a dostaneš kvíz, tahák a kartičky vygenerované z obsahu.

## Funkce

- Nahrání PDF a dalších studijních souborů
- AI generování kvízu, taháku a flashcards
- Poznámky a pracovní prostor u každého materiálu
- Freemium model (1 dokument zdarma, pak Pro přes Stripe)
- Supabase auth, úložiště a databáze

## Lokální spuštění

```bash
npm install
cp .env.example .env.local
# doplň klíče v .env.local — viz komentáře v souboru
npm run dev
```

Aplikace běží na [http://localhost:3000](http://localhost:3000).

## Proměnné prostředí

Šablona je v [`.env.example`](.env.example). **Nikdy necommituj `.env.local`** — obsahuje API klíče a tajemství.

Minimálně pro plný provoz:

| Proměnná | Účel |
|----------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase projekt |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Veřejný klíč klienta |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side operace |
| `GROQ_API_KEY` / `GEMINI_API_KEY` / … | AI generování |
| `STRIPE_*` | Platby (volitelné do zapnutí Pro) |

Bez Supabase a AI klíčů appka naběhne v omezeném lokálním režimu.

## Skripty

```bash
npm run dev      # vývoj
npm run build    # produkční build
npm run lint     # ESLint
npm run check:*  # kontrolní skripty (LaTeX, study flow, …)
```

## Soukromí a bezpečnost

- Uživatelská data jsou v Supabase s Row Level Security.
- Nahrané soubory a text pro generování nejsou veřejné.
- API klíče patří jen do `.env.local` nebo do secret store na hostingu.
- Detaily: [Zásady ochrany soukromí](src/app/privacy/page.tsx) v aplikaci, [SECURITY.md](SECURITY.md) pro hlášení zranitelností.

## Tech stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · Supabase · Groq/Gemini · Stripe

## Licence

Soukromý repozitář. Bez licence pro veřejné použití.
