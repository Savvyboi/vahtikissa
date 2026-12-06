import { escapeHTML as e } from '../app-utils.js';
import { currentStoryCatalogue, previousStories, featuredStory } from './catalogue.js';

const stories = [...Object.values(currentStoryCatalogue), ...previousStories];
export const storyLabels = {
  fi: { title: 'Lait lyhyesti', choose: 'Valitse juttu' },
  sv: { title: 'Lagar i korthet', choose: 'Välj ett lagärende' },
  en: { title: 'Bills in brief', choose: 'Choose a bill' }
};

export const storyPath = (story, frame = story.frames[0]) => `#/stories/${story.id}/${frame}`;

export function icon(name) {
  if (name === 'waves' || name === 'border') return `<span class="icon topic-mark ${name}-mark" aria-hidden="true"></span>`;
  return name === 'lottery'
    ? '<span class="icon lottery-mark" aria-hidden="true"></span>'
    : `<svg class="icon" aria-hidden="true"><use href="./bill-stories/icons.svg#icon-${e(name)}"></use></svg>`;
}

export function storyTray(lang, selectedStory) {
  const language = ['fi', 'sv', 'en'].indexOf(lang);
  return `<nav class="case-list" aria-label="${e(storyLabels[lang].choose)}">${stories.map(story => `
    <a class="story-choice" data-topic="${e(story.id)}" href="${storyPath(story)}"${story.id === selectedStory?.id ? ' aria-current="location"' : ''}>
      <span class="story-ring" aria-hidden="true"><span class="story-cover">${icon(story.cover)}</span></span>
      <span class="story-name">${e(story.names[language])}</span>
    </a>`).join('')}</nav>`;
}

export function mountHomeStoryTray(root, lang) {
  const tray = root.querySelector('[data-home-stories]') || root.querySelector('.hero, .easy-hero');
  tray?.insertAdjacentHTML('afterend', `
    <section class="bill-stories home-story-tray" aria-labelledby="home-stories-title">
      <h2 id="home-stories-title">${e(storyLabels[lang].title)}</h2>
      ${storyTray(lang)}
    </section>`);
}

export function renderHomeFeaturedStory(lang) {
  const language = ['fi', 'sv', 'en'].indexOf(lang);
  const story = stories.find(item => item.id === featuredStory.id);
  const { status, titles, summaries, source, photo } = featuredStory;
  const cropped = ['rajattu', 'beskuren', 'cropped'][language];
  return `<article class="home-featured-story">
    <figure>
      <img src="assets/home-rental-housing.webp" width="896" height="636" alt="${e(photo.alt[language])}" decoding="async">
      <figcaption><a href="${e(photo.source)}">${e(photo.credit)}</a> ·
        <a href="${e(photo.license)}">CC BY 4.0</a> · ${cropped}</figcaption>
    </figure>
    <div class="home-story-copy">
      <p class="home-kicker"><a href="#/stories">${e(storyLabels[lang].title)}</a> <span>${e(status[language])}</span></p>
      <h2><a href="${storyPath(story)}">${e(titles[language])} <span aria-hidden="true">→</span></a></h2>
      <p>${e(summaries[language])}</p>
      <a class="home-story-source" href="${e(source)}" target="_blank" rel="noreferrer">531/2026 · Finlex <span aria-hidden="true">↗</span></a>
    </div>
  </article>`;
}
