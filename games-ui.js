import { escapeHTML as e } from './app-utils.js';

export function gameText(lang, text) {
  return Array.isArray(text) ? text[lang === 'sv' ? 1 : lang === 'en' ? 2 : 0] ?? text[0] : text ?? '';
}

function sourceList(question, lang) {
  const sources = question.sources ?? (question.source ? [question.source] : []);
  const links = sources
    .filter(source => /^(#\/|https:\/\/)/u.test(source.href))
    .map(source => {
      const local = source.href.startsWith('#/');
      const direction = local ? '→' : '↗';
      return `<a href="${e(source.href)}"${local ? '' : ' target="_blank" rel="noopener"'}>${e(gameText(lang, source.label))} <span aria-hidden="true">${direction}</span></a>`;
    });
  return links.length ? `<p class="game-sources">${links.join('')}</p>` : '';
}

export function mountQuiz(main, { lang, draft, questions, stages = [], onRestart }) {
  const t = (fi, sv, en) => gameText(lang, [fi, sv, en]);
  const text = value => e(gameText(lang, value));
  const signature = JSON.stringify(questions.map(question => question.id));

  function keepFocusVisible({ target }) {
    requestAnimationFrame(() => {
      if (document.activeElement !== target) return;
      const header = document.querySelector('.site-header');
      if (!header) return;
      const clearance = target.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      if (clearance < 0) {
        window.scrollBy({ top: clearance - 8, behavior: 'instant' });
      }
    });
  }

  function reset() {
    draft.quiz = { signature, index: 0, answers: [], selection: null };
  }
  if (draft.quiz?.signature !== signature) reset();

  function scoreLine(correct, total) {
    return t(`${correct}/${total} oikein`, `${correct}/${total} rätt`, `${correct}/${total} correct`);
  }

  function matches(question, index) {
    return draft.quiz.answers[index] === question.correct;
  }

  function feedback(question, index) {
    const option = question.options.find(item => item.id === question.correct);
    const answer = matches(question, index) ? t('Oikein', 'Rätt', 'Correct')
      : t('Oikea vastaus', 'Rätt svar', 'Correct answer');
    return `<h3 data-quiz-feedback tabindex="-1">${e(answer)} · ${text(option?.label)}</h3>
      <p>${text(question.explanation)}</p>${sourceList(question, lang)}`;
  }

  function stageSummary() {
    if (!stages.length) return '';
    return `<ul class="game-stage-scores">${stages.map(stage => {
      const stageQuestions = questions.filter(question => question.stage === stage.id);
      const correct = questions.filter((question, index) => question.stage === stage.id && matches(question, index));
      return `<li><strong>${text(stage.label)}</strong><span>${e(scoreLine(correct.length, stageQuestions.length))}</span></li>`;
    }).join('')}</ul>`;
  }

  function review() {
    return `<details class="game-review"><summary>${t('Kertaa vastaukset', 'Gå igenom svaren', 'Review the answers')}</summary>
      <ol>${questions.map((question, index) => {
        const given = question.options.find(option => option.id === draft.quiz.answers[index]);
        const correct = question.options.find(option => option.id === question.correct);
        const yourAnswer = t('Vastauksesi', 'Ditt svar', 'Your answer');
        const correctAnswer = t('Oikea vastaus', 'Rätt svar', 'Correct answer');
        return `<li><h3>${text(question.prompt)}</h3>
          ${question.placement ? '' : question.context ?? ''}
          <p>${yourAnswer} · ${text(given?.label)}</p>
          ${matches(question, index) ? '' : `<p>${correctAnswer} · ${text(correct?.label)}</p>`}
          <p>${text(question.explanation)}</p>${sourceList(question, lang)}</li>`;
      }).join('')}</ol>
    </details>`;
  }

  function showResult() {
    const correct = questions.filter(matches).length;
    main.innerHTML = `<section class="game-quiz game-finish" aria-labelledby="game-quiz-result">
      <h2 id="game-quiz-result" tabindex="-1">${t('Tuloksesi', 'Ditt resultat', 'Your result')}</h2>
      <p class="game-score">${e(scoreLine(correct, questions.length))}</p>
      ${stageSummary()}
      <button class="game-primary" type="button" data-quiz-restart>${t('Pelaa uudelleen', 'Spela igen', 'Play again')}</button>
      ${review()}
    </section>`;
    main.querySelector('[data-quiz-restart]').onclick = () => {
      reset();
      if (onRestart) onRestart();
      else render('heading');
    };
  }

  function bindPlacement(form) {
    const tile = main.querySelector('[data-quiz-tile]');
    const targets = form.querySelector('fieldset');
    let dragging = false;
    tile.draggable = true;
    tile.ondragstart = event => {
      dragging = true;
      targets.classList.add('game-drop-active');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', '');
    };
    tile.ondragend = () => {
      dragging = false;
      targets.classList.remove('game-drop-active');
    };
    targets.ondragover = event => {
      if (!dragging || !event.target.closest('.game-option')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    };
    targets.ondrop = event => {
      const option = event.target.closest('.game-option')?.querySelector('input');
      if (!dragging || !option) return;
      event.preventDefault();
      option.click();
      option.focus({ preventScroll: true });
    };
  }

  function showQuestion() {
    const { index, answers, selection } = draft.quiz;
    const question = questions[index];
    const answered = index in answers;
    const stage = stages.find(item => item.id === question.stage);
    const next = questions[index + 1];
    const nextLabel = !next ? t('Katso tulos', 'Se resultatet', 'See result')
      : next.stage !== question.stage ? t('Seuraava osio', 'Nästa del', 'Next section')
        : t('Seuraava kysymys', 'Nästa fråga', 'Next question');
    const progress = t(`Kysymys ${index + 1}/${questions.length}`, `Fråga ${index + 1}/${questions.length}`,
      `Question ${index + 1}/${questions.length}`);
    const progressLabel = t('Vastatut kysymykset', 'Besvarade frågor', 'Questions answered');
    const placementHint = t('Vedä kuva puolueen kohdalle tai valitse puolue.', 'Dra bilden till ett parti eller välj partiet direkt.',
      'Drag the portrait to a party or select the party directly.');
    const submitLabel = question.placement ? t('Vahvista sijoitus', 'Bekräfta placeringen', 'Confirm placement')
      : t('Tarkista', 'Kontrollera', 'Check answer');
    const options = question.options.map(option => {
      const selected = (answered ? answers[index] : selection) === option.id;
      const result = answered && option.id === question.correct ? t('Oikea', 'Rätt', 'Correct')
        : answered && selected ? t('Vastauksesi', 'Ditt svar', 'Your answer') : '';
      return `<label class="game-option"${answered && option.id === question.correct ? ' data-quiz-correct' : ''}>
        <input type="radio" name="game-answer" value="${e(option.id)}" ${selected ? 'checked' : ''} required>
        <span class="game-option-copy"><strong>${text(option.label)}</strong>
          ${option.detail ? `<small>${text(option.detail)}</small>` : ''}</span>
        ${result ? `<span class="game-option-result">${e(result)}</span>` : ''}
      </label>`;
    }).join('');
    main.innerHTML = `<section class="game-quiz" aria-labelledby="game-quiz-question">
      <div class="game-progress-label">
        ${stage ? `<strong>${text(stage.label)}</strong>` : ''}<span>${e(progress)}</span>
      </div>
      <progress class="game-progress" value="${answers.length}" max="${questions.length}" aria-label="${e(progressLabel)}"></progress>
      <h2 id="game-quiz-question" tabindex="-1">${text(question.prompt)}</h2>
      ${question.context ?? ''}
      <form class="game-question-form${question.placement ? ' game-placement' : ''}">
        ${question.placement && !answered ? `<p id="game-placement-hint">${e(placementHint)}</p>` : ''}
        <fieldset aria-labelledby="game-quiz-question"${question.placement && !answered ? ' aria-describedby="game-placement-hint"' : ''} ${answered ? 'disabled' : ''}>${options}</fieldset>
        ${answered ? '' : `<button class="game-primary" type="submit">${e(submitLabel)}</button>`}
      </form>
      ${answered ? `<div class="game-feedback">${feedback(question, index)}</div>
        <button class="game-primary" type="button" data-quiz-next>${e(nextLabel)}</button>` : ''}
    </section>`;
    const form = main.querySelector('form');
    if (question.placement && !answered) bindPlacement(form);
    form.onchange = event => {
      if (event.target.name === 'game-answer') draft.quiz.selection = event.target.value;
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (answered) return;
      const answer = new FormData(event.currentTarget).get('game-answer');
      if (!question.options.some(option => option.id === answer)) return;
      answers[index] = answer;
      draft.quiz.selection = null;
      render('feedback');
    };
    const advance = main.querySelector('[data-quiz-next]');
    if (advance) {
      advance.onclick = () => {
        draft.quiz.index++;
        render('heading');
      };
    }
  }

  function render(focus) {
    if (draft.quiz.index === questions.length) showResult();
    else showQuestion();
    main.querySelector('.game-quiz').addEventListener('focusin', keepFocusVisible);
    if (focus === 'heading') main.querySelector('h2').focus();
    else if (focus === 'feedback') main.querySelector('[data-quiz-feedback]').focus();
  }

  render();
}
