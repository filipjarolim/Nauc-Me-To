import { LegalArticle } from "@/components/legal-article";
import { APP_NAME } from "@/lib/app";

export const metadata = {
  title: `Soukromí · ${APP_NAME}`,
};

export default function PrivacyPage() {
  return (
    <LegalArticle title="Zásady ochrany soukromí">
      <p>
        {APP_NAME} zpracovává jen údaje potřebné k provozu služby: e-mail pro
        přihlášení, nahrané studijní soubory, poznámky a z materiálu
        vygenerovaný kvíz, tahák a kartičky.
      </p>

      <h2 className="pt-2 font-medium text-foreground">Co ukládáme</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Účet a profil (e-mail, stav předplatného, využití free kreditů)</li>
        <li>Nahrané soubory a metadata (název, počet stran)</li>
        <li>Vygenerovaný obsah vázaný na tvůj účet</li>
        <li>Technické logy hostingu (bez prodeje třetím stranám)</li>
      </ul>

      <h2 className="pt-2 font-medium text-foreground">Kdo má k datům přístup</h2>
      <p>
        Soubory a databázi hostuje Supabase (EU region dle nastavení projektu).
        Text z materiálu posíláme poskytovateli zvoleného AI modelu (např.
        Gemini, Groq, OpenRouter) výhradně za účelem vygenerování studijní
        sady. Platební údaje při předplatném zpracovává Stripe — kartu ani CVV
        neukládáme my.
      </p>

      <h2 className="pt-2 font-medium text-foreground">Doba uchování</h2>
      <p>
        Data držíme po dobu aktivního účtu. Po smazání účtu nebo žádosti o
        výmaz smažeme soubory a záznamy v rozsahu, který umožňuje technická
        infrastruktura a zákon (např. účetní doklady u plateb).
      </p>

      <h2 className="pt-2 font-medium text-foreground">Tvá práva</h2>
      <p>
        Můžeš požádat o přístup ke svým údajům, opravu, výmaz nebo omezení
        zpracování. Účet můžeš smazat odhlášením a žádostí přes nastavení /
        kontakt. Právní základ je plnění smlouvy (poskytování služby) a
        oprávněný zájem na zabezpečení a provozu. Údaje neprodáváme ani
        neprofilujeme pro reklamu.
      </p>

      <h2 className="pt-2 font-medium text-foreground">Cookies</h2>
      <p>
        Používáme jen cookies nutné k relaci, vzhledu a volbě AI modelu. Více
        v sekci{" "}
        <a href="/cookies" className="underline-offset-4 hover:underline">
          Cookies
        </a>
        .
      </p>

      <p className="pt-2">
        Správce: provozovatel {APP_NAME}. Kontakt přes účet v aplikaci nebo
        majitele služby.
      </p>
    </LegalArticle>
  );
}
