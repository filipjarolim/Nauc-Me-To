# Bezpečnost

## Hlášení zranitelností

Pokud najdeš bezpečnostní problém v NaučMěTo, napiš prosím na kontakt uvedený u provozovatele služby (v aplikaci nebo u majitele repozitáře). **Neotvírej veřejný issue** s detaily exploitu.

Co uvést:

- popis problému a dopad
- kroky k reprodukci
- případný proof-of-concept (bez zneužití cizích dat)

Snažíme se odpovědět do několika pracovních dnů.

## Co nepatří do gitu

- `.env.local` a jakékoli soubory s API klíči
- `SUPABASE_SERVICE_ROLE_KEY`, Stripe secret keys, AI provider keys
- lokální databáze v `.data/`
- nahrané uživatelské soubory

Repozitář má být **private**. Před push zkontroluj `git status` a že `.env.local` není ve staging area.
