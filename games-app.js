import { escapeHTML as e } from './app-utils.js';
import { gameText } from './games-ui.js';

const gameStyles = new Map();

function loadGameStyle(name) {
  if (!gameStyles.has(name)) {
    gameStyles.set(name, new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = name;
      link.onload = resolve;
      link.onerror = () => {
        gameStyles.delete(name);
        link.remove();
        reject(new Error(`Could not load ${name}`));
      };
      document.head.append(link);
    }));
  }
  return gameStyles.get(name);
}

export function loadGame(page) {
  const styles = ['games.css'];
  let module;
  if (page === 'triathlon') {
    styles.push('triathlon.css');
    module = import('./triathlon-app.js');
  } else if (page === 'political-quiz' || page === 'weekly-quiz') {
    module = import('./political-quiz-app.js');
  } else if (page === 'budget-challenge') {
    styles.push('budget-challenge.css');
    module = import('./budget-challenge-app.js');
  } else {
    module = Promise.resolve({ mountGames });
  }
  return Promise.all([module, ...styles.map(loadGameStyle)]).then(([game]) => game);
}

const activities = [
  {
    id: 'triathlon',
    name: ['Politiikan kolmiottelu', 'Politisk trekamp', 'Political Triathlon'],
    intro: [
      'Yhdistä kansanedustaja puolueeseen, vastaa eduskuntakysymyksiin ja tunnista puhuja aidosta puheenvuorosta.',
      'Koppla en ledamot till rätt parti, svara på riksdagsfrågor och identifiera talaren utifrån ett verkligt anförande.',
      'Match MPs to parties, answer Parliament questions and identify the speaker from a real speech.'
    ],
    events: [
      ['Puolueet', 'Partier', 'Parties'],
      ['Perustiedot', 'Grundkunskaper', 'Civics'],
      ['Puheenvuorot', 'Anföranden', 'Speeches']
    ]
  },
  {
    id: 'political-quiz',
    name: ['Politiikan perusvisa', 'Politikens grunder', 'Finnish Politics Quiz'],
    intro: [
      'Testaa tietosi eduskunnasta, vaaleista, lakien säätämisestä ja vaikuttamisesta.',
      'Testa dina kunskaper om riksdagen, val, lagstiftning och möjligheter att påverka.',
      'Test what you know about Parliament, elections, lawmaking and public participation.'
    ]
  },
  {
    id: 'weekly-quiz',
    name: ['Viikon visa', 'Veckans quiz', 'Weekly Quiz'],
    intro: [
      'Mitä eduskunnassa tapahtui? Vastaa kysymyksiin viikon asioista ja tarkista alkuperäiset lähteet.',
      'Vad hände i riksdagen? Svara på frågor om veckans ärenden och se originalkällorna.',
      'What happened in Parliament? Answer questions from the week and check the original records.'
    ]
  },
  {
    id: 'budget-challenge',
    name: ['Budjettitehtävä', 'Budgetutmaningen', 'Budget Challenge'],
    intro: [
      'Etsi säästöjä valtion budjetista ja pidä tehtävässä suojatut määrärahat ennallaan.',
      'Hitta besparingar i statsbudgeten och behåll de skyddade anslagen i uppgiften.',
      'Find savings in the state budget while protecting the spending areas in your mission.'
    ]
  }
];

const title = ['Pelit ja visat', 'Spel och quiz', 'Games and quizzes'];
const intro = [
  'Kokeile, mitä tiedät Suomen politiikasta. Pelit perustuvat eduskunnan ja valtion avoimiin tietoihin.',
  'Testa dina kunskaper om finländsk politik. Spelen bygger på riksdagens och statens öppna data.',
  'See what you know about Finnish politics. The games use open parliamentary and government data.'
];
const play = ['Pelaa', 'Spela', 'Play'];

function activityCard(activity, lang) {
  const text = value => e(gameText(lang, value));
  const games = activity.events;
  const artwork = games
    ? `<ul class="games-sports">${games.map((label, index) => `<li>
        <span class="game-sport-mark" aria-hidden="true">${index + 1}</span><span>${text(label)}</span>
      </li>`).join('')}</ul>`
    : `<span class="games-card-art games-art-${activity.id}" aria-hidden="true">
        <i></i><i></i><i></i>
      </span>`;
  return `<li class="games-card games-card-${activity.id}">
    ${artwork}
    <div class="games-card-copy">
      <h2><a href="#/games/${activity.id}">${text(activity.name)}</a></h2>
      <p>${text(activity.intro)}</p>
      <span class="games-card-action" aria-hidden="true">${text(play)} <span>→</span></span>
    </div>
  </li>`;
}

export function mountGames(root, { page, lang }) {
  const text = value => e(gameText(lang, value));
  const missing = ['Peliä ei löydy', 'Spelet hittades inte', 'Game not found'];
  root.innerHTML = `<div class="page games-page games-hub">
    <header class="games-heading">
      <h1>${text(page ? missing : title)}</h1>
      ${page ? '' : `<p class="lead">${text(intro)}</p>`}
    </header>
    <ul class="games-catalogue">${activities.map(game => activityCard(game, lang)).join('')}</ul>
  </div>`;
}
