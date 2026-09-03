import { LegalArticle } from "@/components/legal-article";
import { APP_NAME } from "@/lib/app";

export const metadata = {
  title: `Podmínky · ${APP_NAME}`,
};

export default function TermsPage() {
  return (
    <LegalArticle title="Obchodní podmínky">
      <p>
        {APP_NAME} je služba pro přípravu ke zkouškám. Nahraješ materiál,
        dostaneš kvíz a tahák. Výstup je studijní pomůcka, ne záruka výsledku
        u zkoušky.
      </p>
      <p>
        Jeden dokument a jedna sada jsou zdarma. Další nahrávky a generování
        jsou v tarifu Pro, podle měsíčního limitu na stránce Ceník. Platba
        probíhá přes Stripe. Předplatné jde zrušit v zákaznickém portálu.
      </p>
      <p>
        Odpovídáš za to, že máš právo materiál nahrát. Neukládej sem cizí
        obsah, který nesmíš šířit. Službu můžeme omezit při zneužití nebo
        překročení technických limitů.
      </p>
      <p>
        Model může udělat chybu. Tahák a kvíz si vždycky zkontroluj podle
        přednášek.
      </p>
    </LegalArticle>
  );
}
