import { LegalArticle } from "@/components/legal-article";
import { APP_NAME } from "@/lib/app";

export const metadata = {
  title: `Cookies · ${APP_NAME}`,
};

export default function CookiesPage() {
  return (
    <LegalArticle title="Cookies">
      <p>
        Používáme jen cookies nutné k přihlášení, relaci, volbě světlého nebo
        tmavého vzhledu a vybranému AI modelu. Žádné reklamní ani sledovací
        cookies třetích stran.
      </p>
      <p>
        Bez relace by nešlo zůstat přihlášený. Vzhled si pamatujeme v
        prohlížeči, aby se po obnovení stránky nepřepnul.
      </p>
    </LegalArticle>
  );
}
