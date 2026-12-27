import { sections, Page } from '../core/sections.js';
import { first, icon, esc, activeCampus } from '../ui.js';
import { searchField } from './board.js';
import { controls } from '../features/availability.js';
import { academicControls } from '../features/academics.js';
import { marketControls } from '../features/market.js';
import { lifeControls } from '../features/campus-life.js';

function heading(page, me) {
  const section = sections[page];
  const { name, symbol } = section;
  const action = `<button class="primary" data-act="${section.action}">${icon('plus', 19)}${section.label}</button>`;
  if (page === Page.feed)
    return `<section class="hero">
 <div class="campus">${icon('map-pin', 16)}BITS ${activeCampus.name}</div>
 <h1>Hey, ${first(me.name)}! <span>👋</span></h1>
 <p>Need a hand with something on campus?</p>
 ${action}</section>`;
  return `<section class="section-banner">
 <div class="section-symbol">${icon(symbol, 27)}</div>
 <div><h1>${esc(section.title || name)}</h1><p>${section.description}</p></div>
 ${action}</section>`;
}
function toolbar(page, data, academicPosts) {
  switch (page) {
    case Page.lost:
      return searchField('Search items', 'Search by item, description or landmark');
    case Page.groups:
      return searchField('Search groups', 'Search places and orders');
    case Page.market:
      return marketControls();
    case Page.academics:
      return academicControls(academicPosts);
    case Page.life:
      return lifeControls;
    default:
      return `<section id="controls" aria-label="Availability and trips">${controls(data)}</section>`;
  }
}
export function layout(page, data, academicPosts) {
  return `<div class="wrap" data-page="${sections[page].key}">
 ${heading(page, data.me)}
 ${toolbar(page, data, academicPosts)}
 <section id="requests" aria-label="${esc(sections[page].name)}"></section>
 <footer>${data.demo ? 'Local demo · Sample profiles and requests · <button class="link" data-act="logout">Student sign-in</button>' : 'CampusHelp · BITS ' + activeCampus.name} · <a href="/privacy.html">Privacy policy</a></footer></div>`;
}
