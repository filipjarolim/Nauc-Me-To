import { LegalArticle } from "@/components/legal-article";
import { APP_NAME } from "@/lib/app";

export const metadata = {
  title: `Právní informace · ${APP_NAME}`,
};

export default function LegalPage() {
  return (
    <LegalArticle title="Právní informace">
      <p>
        Služba: {APP_NAME}. Webová aplikace pro kvíz a tahák ze studijních
        materiálů.
      </p>
      <p>
        Tyto stránky doplňují Soukromí, Podmínky a Cookies. Rozhodné právo je
        právo České republiky, pokud kogentní předpisy nestanoví jinak.
      </p>
      <p>
        Identifikační údaje provozovatele (jméno, sídlo, IČO) doplníme před
        ostrým spuštěním plateb. Do té doby jde o provoz v přípravě.
      </p>
    </LegalArticle>
  );
}
