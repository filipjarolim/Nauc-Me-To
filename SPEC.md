# SPEC.md: NaučMěTo (SaaS Master Architecture & Implementation Plan)

## 1. PROJECT OVERVIEW
NaučMěTo je B2C mikro-SaaS pro studenty. Řeší problém neefektivního učení z masivních prezentací a skript. Uživatel nahraje studijní PDF materiál (přednáškové slajdy, skripta) a systém pomocí LLM vygeneruje:
1. **Active Recall Quiz:** 15 vysoce pravděpodobných zkouškových otázek s možnostmi a okamžitým vysvětlením.
2. **High-Yield Cheat Sheet:** Strukturovaný tahák obsahující pouze klíčové definice, vzorce, principy a bullet pointy.

Aplikace funguje jako responzivní web (optimalizovaný pro desktop i mobil jako PWA) s freemium modelem (1 dokument zdarma, pak paywall přes Stripe / Lemon Squeezy).

---

## 2. TECH STACK SPECIFICATION
- **Framework:** Next.js 15 (App Router, Server Actions, TypeScript)
- **Styling & UI:** Tailwind CSS v4, shadcn/ui komponenty, Lucide React ikony
- **Backend & Database:** Supabase (Postgres, Auth, Storage, Row Level Security)
- **AI Processing:** Groq API (OpenAI-compatible, `groq-sdk`) s modelem `openai/gpt-oss-120b` (náhrada za vypnutý `llama-3.3-70b-versatile`), fallback `openai/gpt-oss-20b`. JSON mode, 131k kontext. Free tier bez karty. Klíč `GROQ_API_KEY` je potřeba až ve Fázi 4 (generování). Až do té doby appka běží v lokálním náhledu bez cloudových klíčů – žádná mock data, jen prázdné stavy.
- **PDF Extraction:** `pdf-parse` (Node.js server-side parsing)
- **Validation:** Zod (striktní typová kontrola AI výstupů i requestů)
- **Payments:** Stripe Checkout / Customer Portal s webhooky
- **Deployment:** Vercel

---

## 3. DATABASE SCHEMA & STORAGE (Supabase SQL)

Spusť v Supabase SQL editoru:

```sql
-- 1. PROFILES (Navázáno na Supabase Auth)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  is_subscribed boolean default false,
  stripe_customer_id text,
  stripe_subscription_id text,
  free_credits_used int default 0,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RLS Profiles
alter table public.profiles enable row level security;
create policy "Users can view own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

-- 2. DOCUMENTS
create table public.documents (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  file_path text not null,
  page_count int default 0,
  notes text not null default '',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RLS Documents
alter table public.documents enable row level security;
create policy "Users can manage own documents" on public.documents for all using (auth.uid() = user_id);

-- 3. EXAM KITS (Vygenerovaný materiál)
create table public.exam_kits (
  id uuid default gen_random_uuid() primary key,
  document_id uuid references public.documents(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  cheat_sheet text not null, -- Markdown formát
  quiz_data jsonb not null,  -- Pole otázek (otázka, možnosti, správná volba, vysvětlení)
  flashcards jsonb not null default '[]'::jsonb,
  share_token text unique,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RLS Exam Kits
alter table public.exam_kits enable row level security;
create policy "Users can read own kits" on public.exam_kits for select using (auth.uid() = user_id);
create policy "Users can insert own kits" on public.exam_kits for insert with check (auth.uid() = user_id);
create policy "Users can update own kits" on public.exam_kits for update using (auth.uid() = user_id);
create policy "Users can delete own kits" on public.exam_kits for delete using (auth.uid() = user_id);

-- Migrace (existující DB):
-- alter table public.documents add column if not exists notes text not null default '';
-- alter table public.exam_kits add column if not exists flashcards jsonb not null default '[]'::jsonb;
-- alter table public.exam_kits add column if not exists share_token text unique;
-- create policy "Users can insert own kits" on public.exam_kits for insert with check (auth.uid() = user_id);
-- create policy "Users can update own kits" on public.exam_kits for update using (auth.uid() = user_id);

-- Auto-create profile trigger on signup
create or replace function public.handle_new_user()
returns trigger as $$ begin   insert into public.profiles (id, email)   values (new.id, new.email);   return new; end; $$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Supabase Storage: Vytvoř privátní bucket 'study-docs'
```

---

## 4. CORE APPLICATION MODULES & FLOWS

### Module A: Authentication & Layout

* Autentizace přes Supabase Auth (`@supabase/ssr`).
* Login flow: Email Magic Link + Google OAuth.
* Root layout: Minimalistický, tmavý/světlý režim (Tailwind `dark:` class), horní header s avatarem uživatele, stavem předplatného a tlačítkem „Upgrade“.

### Module B: Dashboard & Document Upload

* Hlavní stránka `/dashboard`:
* Seznam již vygenerovaných Exam Kitů (karty s datem, názvem a počtem otázek).
* Přetahovací zóna (Drag & Drop Dropzone) pro PDF:
* Omezení: pouze `.pdf`, max velikost 25 MB.
* Kontrola limitů před uploadem: Pokud `is_subscribed == false` a `free_credits_used >= 1`, upload se zablokuje a otevře se Paywall modal.

* Upload flow:
1. Získat podepsanou URL nebo nahrát přímo do Supabase Storage `study-docs/[user_id]/[file_name]`.
2. Zapsat záznam do tabulky `documents`.
3. Přesměrovat uživatele na `/kit/[id]` se stavem `generating...`.

### Module C: AI Processing Pipeline (`/api/generate`)

* Server-side endpoint nebo Server Action:
1. Stáhne PDF ze Supabase Storage.
2. Extrahuje text pomocí `pdf-parse`.
3. Ořeže/vyčistí redundantní bílé znaky.
4. Pošle text do LLM s vynuceným strukturovaným JSON výstupem.

**Zod Schema pro validaci výstupu:**

```typescript
import { z } from "zod";

export const ExamKitSchema = z.object({
  cheatSheet: z.string().describe("Markdown text containing high-yield exam summary, definitions, key formulas and bullet points."),
  questions: z.array(
    z.object({
      id: z.number(),
      question: z.string(),
      options: z.array(z.string()).length(4),
      correctIndex: z.number().min(0).max(3),
      explanation: z.string().describe("Why this is correct and why other options are wrong.")
    })
  ).min(10).max(15)
});
```

**System Prompt pro LLM:**

> "Jsi elitní univerzitní profesor a zkoušející. Tvým úkolem je analyzovat studijní materiál z PDF a vytvořit nekompromisní zkouškovou přípravu. Ignoruj úvodní omáčku a organizační slajdy. Zaměř se na to, co se typicky objevuje na testech: definice, vztahy, vzorce, porovnání konceptů a chytáky. Vrať striktní JSON odpovídající definovanému schématu."

### Module D: Interactive Study View (`/kit/[id]`)

Obrazovka rozdělená na dvě záložky (Tabs):

1. **Tab 1: Active Recall Quiz**
* Kartový interface (jedna otázka po druhé nebo seznam s možností vyplňování).
* Po kliknutí na možnost okamžitá vizuální odezva: Zelená (správně), Červená (špatně).
* Rozbalovací panel s detailním vysvětlením (`explanation`).
* Progress bar (např. 7/15 hotovo) + skóre na konci.

2. **Tab 2: High-Yield Cheat Sheet**
* Vykreslený Markdown pomocí `react-markdown` a `@tailwindcss/typography`.
* Možnost jedním klikem zkopírovat do schránky nebo exportovat do čistého tiskového PDF (`window.print()`).

### Module E: Paywall & Monetization (Stripe)

* Pricing:
* **Free:** 1 nahraný dokument (na vyzkoušení).
* **Semester Pass (One-time):** 290 Kč (~$12) na 4 měsíce NEBO **Měsíční sub:** 149 Kč/měsíc.

* Stripe integrace:
* API route `/api/stripe/checkout`: Vytvoří checkout session s `client_reference_id = user.id`.
* API route `/api/stripe/webhook`:
* Odchytává `checkout.session.completed` a `customer.subscription.deleted`.
* Aktualizuje záznam v `public.profiles`: `is_subscribed = true`, `stripe_customer_id = session.customer`.

* Stripe Customer Portal pro správu předplatného.
* Klíče (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_SEMESTER`, `STRIPE_PRICE_MONTHLY`) jsou volitelné. Bez nich appka běží, checkout vrátí 503 a paywall nic neúčtuje.

---

## 5. UI/UX GUIDELINES & MOBILE FIRST RULES

* Využij hotové komponenty ze **shadcn/ui**: `Button`, `Card`, `Tabs`, `Dialog` (pro Paywall), `Progress`, `Badge`.
* Mobile layout: Spodní sticky bar na mobilu pro rychlé přepínání mezi kvízem a tahákem.
* Zero-clutter: Žádné zbytečné animace zdržující uživatele. Fokus je na rychlost a čitelnost textu.

---

## 6. STEP-BY-STEP IMPLEMENTATION PLAN FOR CURSOR

Postupuj modulárně. Po každé fázi se ujisti, že kód nemá žádné TypeScript errory.

### FÁZE 1: Scaffolding & Setup

1. Nastavit Tailwind a nainstalovat základní shadcn komponenty (`button`, `card`, `tabs`, `dialog`, `badge`, `progress`).
2. Nastavit Supabase Client (browser + server helpers přes `@supabase/ssr`).
3. Vytvořit soubory s typy z databáze (`types/database.ts`).

### FÁZE 2: Auth & Layout

1. Vytvořit `/login` stránku (jednoduché přihlášení Google + Email link).
2. Implementovat chráněnou routu `/dashboard` pomocí Next.js Middleware.
3. Vytvořit Nav komponentu zobrazující profil a stav kreditů.

### FÁZE 3: Upload & File Storage

1. Vytvořit drag-and-drop komponentu pro nahrávání PDF na `/dashboard`.
2. Ošetřit limity (velikost, formát, kontrola zda uživatel nevyčerpal free kredit).
3. Server Action na upload souboru do Supabase Storage a zápis do `documents`.

### FÁZE 4: AI Engine & Generation Flow

1. Nainstalovat balíčky pro LLM a PDF parsing.
2. Vytvořit `/api/generate` endpoint, který:
* Validuje uživatele.
* Přečte PDF stream a extrahuje text.
* Zavolá LLM s JSON modem a Zod validací.
* Uloží výsledek do `exam_kits` a inkrementuje `free_credits_used`.

3. Vytvořit loading stav na frontendu s jasnými hláškami (např. *„Čtu slajdy...“*, *„Formuluji zkušební chytáky...“*).

### FÁZE 5: Interactive Kit Viewer

1. Postavit stránku `/kit/[id]`.
2. Implementovat interaktivní Quiz komponentu (výběr odpovědí, okamžitý feedback, skóre).
3. Implementovat Cheat Sheet komponentu s Markdown stylingem a tlačítkem „Kopírovat“.

### FÁZE 6: Stripe Monetizace & Paywall

1. Vytvořit Paywall Dialog komponentu, která vyskočí při pokusu o 2. upload u neplatícího uživatele.
2. Vytvořit `/api/stripe/checkout` a Stripe webhook handler.
3. Otestovat flow pomocí Stripe CLI.
