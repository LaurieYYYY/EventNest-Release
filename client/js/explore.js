import { fetchJson } from './api.js';
import { createBookmarkControl } from './bookmark-control.js';
import {
  bookmarkCount, copyFilters, dateTime, element, eventCover, exploreUrl, link, statusBadge,
} from './discovery.js';

const params = new URLSearchParams(location.search);
const form = document.querySelector('#event-filters');
const message = document.querySelector('#event-message');
const list = document.querySelector('#event-list');
const pagination = document.querySelector('#pagination');
const clearFilters = document.querySelector('#clear-filters');

if (params.get('account') === 'deleted') {
  params.delete('account');
  history.replaceState(null, '', exploreUrl(params) + location.hash);
  document.querySelector('#account-notice').hidden = false;
}

form.elements.q.value = params.get('q') ?? '';
form.elements.category.value = params.get('category') ?? '';
const statusFilter = form.elements.status;
statusFilter.value = params.get('status') ?? '';
if (statusFilter.selectedIndex === -1) statusFilter.value = '';
clearFilters.hidden = !params.size;

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const filters = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (value.trim()) filters.set(name, value.trim());
  }
  location.assign(exploreUrl(filters));
});

function renderCard(event) {
  const card = element('article', 'card event-card');
  const body = element('div', 'event-card-body');
  const category = element('p', 'category', event.category);

  const route = copyFilters(params);
  route.set('id', String(event.event_id));
  const title = element('h2');
  title.append(link(`/event.html?${route}`, event.title, 'event-link'));
  const starts = element('p', 'event-date');
  starts.append(dateTime(event.start_at));
  const location = element('p', 'event-location', event.location);
  const context = element('div', 'card-context');
  const count = element('span', 'bookmark-count', bookmarkCount(event.bookmark_count));
  context.append(statusBadge(event.status), count, createBookmarkControl(event, { countElement: count, compact: true }));
  body.append(category, title, starts, location, context);
  card.append(eventCover(event), body);
  return card;
}

function pageUrl(number) {
  const filters = copyFilters(params);
  if (number > 1) filters.set('page', String(number));
  else filters.delete('page');
  return exploreUrl(filters);
}

function renderPagination(page, count) {
  if (count < 2) return;
  const currentPage = element('span', '', `Page ${page} of ${count}`);
  const previousPage = page > 1 ? link(pageUrl(page - 1), 'Previous', 'button button-secondary page-link') : element('span');
  const nextPage = page < count ? link(pageUrl(page + 1), 'Next', 'button button-secondary page-link') : element('span');
  pagination.append(previousPage, currentPage, nextPage);
  pagination.hidden = false;
}

async function loadEvents() {
  try {
    const { events, page, page_size, total } = await fetchJson(`/api/events${location.search}`);
    if (events.length === 0) {
      message.textContent = total ? 'No events on this page.' : 'No events match your search.';
      if (total) message.append(' ', link(pageUrl(1), 'Return to page 1'));
      return;
    }
    message.textContent = `${total} ${total === 1 ? 'event' : 'events'}`;
    list.append(...events.map(renderCard));
    renderPagination(page, Math.ceil(total / page_size));
  } catch (error) {
    message.classList.add('error');
    message.textContent = error.status === 400
      ? 'These search filters are invalid. Change them or clear your filters.'
      : 'Could not load events. Refresh the page to try again.';
  } finally {
    list.removeAttribute('aria-busy');
  }
}

loadEvents();
