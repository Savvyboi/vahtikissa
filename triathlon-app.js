import { mountQuiz, gameText } from './games-ui.js';

import { questionsPerEvent, stages, triathlonQuestions } from './triathlon-content.js';

const heading = ['Politiikan kolmiottelu', 'Politisk trekamp', 'Political Triathlon'];
const intro = [
  `Yhdistä kansanedustajat puolueisiin, vastaa eduskuntakysymyksiin ja tunnista puhujat täysistunnoista. Jokaisessa lajissa on ${questionsPerEvent} kysymystä.`,
  `Para ihop ledamöter med partier, svara på frågor om riksdagen och känn igen talare från plenum. Varje gren har ${questionsPerEvent} frågor.`,
  `Match MPs to their parties, answer questions about Parliament, and identify speakers from plenary debates. Each event has ${questionsPerEvent} questions.`,
];

export async function mountGames(root, { lang, current = () => true, draft = {} }) {
  if (!current()) return;

  root.innerHTML = `<div class="page games-page">
    <header class="games-heading">
      <h1>${gameText(lang, heading)}</h1>
      <p>${gameText(lang, intro)}</p>
    </header>
    <div data-triathlon-main></div>
  </div>`;

  const main = root.querySelector('[data-triathlon-main]');
  function start() {
    draft.content ??= {};
    mountQuiz(main, {
      lang, draft, stages, questions: triathlonQuestions(draft.content, lang),
      onRestart() {
        draft.content = {};
        start();
        main.querySelector('h2').focus();
      },
    });
  }
  start();
}
