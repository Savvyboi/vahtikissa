import { escapeHTML as e } from "./app-utils.js";
import { gameText, mountQuiz } from "./games-ui.js";

const copy = {
  politicalTitle: ["Politiikan perusvisa", "Politikens grunder", "Finnish Politics Quiz"],
  politicalIntro: [
    "Testaa, miten Suomen eduskunta toimii, miten laki syntyy ja miten voit vaikuttaa.",
    "Testa vad du vet om hur Finlands riksdag fungerar, hur lagar stiftas och hur du kan påverka.",
    "Test what you know about Finland’s Parliament, how laws are made, and how you can take part.",
  ],
  weeklyTitle: ["Viikon visa", "Veckans quiz", "Weekly Quiz"],
  weeklyIntro: [
    "Testaa tietosi viikon eduskuntatapahtumista ja lakimuutoksista. Jokaisen vastauksen yhteydessä näet lähteen.",
    "Testa dina kunskaper om veckans riksdagshändelser och lagändringar. Källan visas vid varje svar.",
    "Test what you know about the week’s parliamentary business and changes in the law. Each answer comes with a source.",
  ],
  selector: ["Valitse viikko", "Välj vecka", "Choose a week"],
  latest: ["Uusin visa", "Senaste frågesporten", "Latest quiz"],
  archive: ["Arkisto", "Arkiv", "Archive"],
};

function editionDate(lang, edition) {
  const format = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return format.formatRange(new Date(edition.startDate), new Date(edition.endDate));
}

function renderPage(root, title, intro) {
  root.innerHTML = `<article class="page games-page">
    <header class="games-heading">
      <h1>${e(title)}</h1>
      <p>${e(intro)}</p>
    </header>
    <div data-edition-picker></div>
    <div data-quiz-region></div>
  </article>`;
}

function mountWeekly(root, { lang, draft, editions }) {
  const t = value => gameText(lang, value);
  const latest = editions[0];
  const selected = editions.find(edition => edition.id === draft.editionId) ?? latest;
  const date = edition => e(editionDate(lang, edition));
  const option = edition => `<option value="${e(edition.id)}"${edition.id === selected.id ? " selected" : ""}>${date(edition)}</option>`;
  const picker = root.querySelector("[data-edition-picker]");
  const quizRegion = root.querySelector("[data-quiz-region]");
  draft.editions ??= {};

  function show(edition) {
    draft.editionId = edition.id;
    editionTitle.textContent = t(edition.title);
    const editionDraft = draft.editions[edition.id] ??= {};
    mountQuiz(quizRegion, { lang, draft: editionDraft, questions: edition.questions });
  }

  picker.className = "game-editions";
  if (editions.length > 1) {
    picker.innerHTML = `<label for="weekly-quiz-edition">${e(t(copy.selector))}</label>
      <select id="weekly-quiz-edition" aria-controls="weekly-quiz-questions">
        <optgroup label="${e(t(copy.latest))}">${option(latest)}</optgroup>
        <optgroup label="${e(t(copy.archive))}">${editions.slice(1).map(option).join("")}</optgroup>
      </select>`;
    picker.querySelector("select").onchange = event => {
      const edition = editions.find(item => item.id === event.currentTarget.value);
      show(edition ?? latest);
    };
  } else {
    picker.innerHTML = `<p>${date(selected)}</p>`;
  }
  const editionTitle = document.createElement("p");
  editionTitle.className = "game-edition-title";
  picker.after(editionTitle);
  quizRegion.id = "weekly-quiz-questions";
  show(selected);
}

export async function mountGames(root, { page, lang, current = () => true, draft = {} }) {
  const t = value => gameText(lang, value);
  if (page === "weekly-quiz") {
    const { orderedEditions, weeklyQuiz } = await import("./weekly-quiz-content.js");
    if (!current()) return;
    renderPage(root, t(copy.weeklyTitle), t(copy.weeklyIntro));
    mountWeekly(root, { lang, draft, editions: orderedEditions(weeklyQuiz) });
  } else {
    const { politicalQuiz, politicalQuizStages } = await import("./political-quiz-content.js");
    if (!current()) return;
    renderPage(root, t(copy.politicalTitle), t(copy.politicalIntro));
    mountQuiz(root.querySelector("[data-quiz-region]"), { lang, draft, questions: politicalQuiz, stages: politicalQuizStages });
  }
}
