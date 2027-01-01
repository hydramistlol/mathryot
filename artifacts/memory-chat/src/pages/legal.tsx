import { documents, operator } from "../lib/legal";
import { usePageTitle } from "../use-page-title";
import SiteHeader from "../components/site-header";
import LegalLinks from "../components/legal-links";

export default function LegalPage({page}: {page: keyof typeof documents}) {
  const {title,sections} = documents[page];
  usePageTitle(title);
  return <main className="memory-page masikov-refined">
    <SiteHeader />
    <article className="legal-document">
      <h1>{title}</h1>
      <aside>
        {Object.values(operator).every(Boolean) ? "Действует с " + operator.effective :
          "Проект для тестирования. Реквизиты оператора и условия размещения ещё не утверждены."}
        {operator.name && <p>Оператор — {operator.name}</p>}
        {operator.address && <p>{operator.address}</p>}
        {operator.email && <p>Для обращений — {operator.email}</p>}
        {operator.providers && <p>{operator.providers}</p>}
      </aside>
      {sections.map(([heading,...paragraphs])=><section key={heading}>
        <h2>{heading}</h2>
        {paragraphs.map(text=><p key={text}>{text}</p>)}
      </section>)}
      <LegalLinks />
    </article>
  </main>;
}
