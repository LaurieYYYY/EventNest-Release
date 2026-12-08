import { fetchJson } from './api.js';
import { createBookmarkControl } from './bookmark-control.js';
import { createEventUpdates } from './event-updates.js';
import {
  bookmarkCount, copyFilters, dateTime, element, eventCover, exploreUrl, link, safeHttpsUrl, statusBadge,
} from './discovery.js';
import { ownerActions } from './manage-event.js';
import { getCurrentUser } from './session-nav.js';

const params = new URLSearchParams(location.search);
const back = document.querySelector('#back-to-events');
const heading = document.querySelector('#event-title');
const message = document.querySelector('#detail-message');
const detail = document.querySelector('#event-detail');

back.href = exploreUrl(copyFilters(params));

function participation(event) {
  const section = element('section', 'card detail-panel join-panel');
  const title = element('h2', '', 'How to join');
  section.append(title);

  switch (event.join_method) {
    case 'external_link': {
      const url = safeHttpsUrl(event.join_url);
      section.append(url
        ? link(url, 'Register on the organizer’s site', 'button button-primary')
        : element('p', '', 'The organizer’s registration link is unavailable.'));
      break;
    }
    case 'email': {
      const email = event.join_email;
      const safeAddress = email && /^[^\s@?&#/\\]+@[^\s@?&#/\\]+$/.test(email);
      if (safeAddress) {
        const address = `mailto:${encodeURIComponent(email).replace('%40', '@')}`;
        section.append(element('p', 'join-address', email));
        section.append(link(address, 'Email organizer', 'button button-primary'));
      } else {
        section.append(element('p', '', 'The organizer’s email address is unavailable.'));
      }
      break;
    }
    case 'walk_in':
      section.append(element('p', '', 'Walk in at the event location.'));
      break;
    case 'first_come_first_served':
      section.append(element('p', '', 'First come, first served.'));
      if (event.capacity !== null) section.append(element('p', '', `Capacity: ${event.capacity}`));
      break;
  }

  if (event.join_notes) section.append(element('p', 'user-text', event.join_notes));
  return section;
}

function showCoverViewer(image, trigger) {
  const viewer = element('dialog', 'cover-viewer');
  viewer.setAttribute('aria-label', 'Event cover image');

  const fullImage = image.cloneNode();
  const close = element('button', 'button button-secondary cover-viewer-close', '×');
  close.type = 'button';
  close.autofocus = true;
  close.setAttribute('aria-label', 'Close image viewer');

  close.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('close', () => {
    viewer.remove();
    trigger.focus({ preventScroll: true });
  });

  viewer.append(fullImage, close);
  document.body.append(viewer);
  viewer.showModal();
}

function detailCover(event) {
  const placeholder = eventCover(event, 'eager');
  const image = placeholder.querySelector('img');
  if (!image) return placeholder;

  const cover = element('div');
  const trigger = element('button', 'detail-cover-trigger');
  const hint = element('span', 'detail-cover-hint', 'View fullscreen');
  image.alt = `Cover image for ${event.title}`;
  trigger.type = 'button';
  trigger.hidden = true;
  trigger.setAttribute('aria-label', 'View event cover fullscreen');
  trigger.setAttribute('aria-haspopup', 'dialog');
  hint.setAttribute('aria-hidden', 'true');

  image.addEventListener('load', () => {
    placeholder.hidden = true;
    trigger.hidden = false;
  }, { once: true });
  trigger.addEventListener('click', () => showCoverViewer(image, trigger));
  trigger.append(image, hint);
  cover.append(placeholder, trigger);
  return cover;
}

function renderDetails(event) {
  heading.textContent = event.title;
  document.title = `${event.title} | EventNest`;

  const context = element('div', 'detail-context');
  const count = element('span', 'bookmark-count', bookmarkCount(event.bookmark_count));
  context.append(
    element('span', 'category', event.category),
    statusBadge(event.status),
    count,
    createBookmarkControl(event, { countElement: count }),
  );

  const description = element('section', 'event-description');
  description.append(
    element('h2', '', 'About this event'),
    element('p', 'user-text', event.description),
  );
  const overview = element('section', 'card detail-panel');
  const facts = element('dl', 'event-facts');
  for (const [name, value] of [
    ['Starts', dateTime(event.start_at)],
    ['Ends', dateTime(event.end_at)],
    ['Location', event.location],
    ['Organizer', event.organizer_name],
  ]) {
    const definition = element('dd');
    definition.append(value);
    facts.append(element('dt', '', name), definition);
  }
  overview.append(element('h2', '', 'Event information'), facts);

  const layout = element('div', 'detail-grid');
  const summary = element('div', 'detail-summary');
  summary.append(overview, participation(event));
  const content = element('div', 'detail-content');
  content.append(description, detailCover(event));
  layout.append(summary, content);
  detail.append(context, layout, createEventUpdates(event));
}

async function showOwnerActions(event) {
  // Public details remain usable while the shared navigation reports sign-in errors.
  const user = await getCurrentUser().catch(() => null);
  if (user?.user_id === event.creator_id) {
    heading.after(ownerActions(event));
    const saved = params.get('saved');
    const feedback = new Map([
      ['created', 'Event created.'], ['edited', 'Event updated.'],
      ['cover-updated', 'Cover image updated.'], ['cover-removed', 'Cover image removed.'],
    ]).get(saved);
    if (feedback) {
      message.classList.add('success');
      message.textContent = feedback;
      message.hidden = false;
    }
  }
}

async function loadEvent() {
  const ids = params.getAll('id');
  try {
    if (ids.length !== 1 || !/^\d+$/.test(ids[0]) || Number(ids[0]) < 1 || !Number.isSafeInteger(Number(ids[0]))) {
      message.classList.add('error');
      message.textContent = 'This event link is invalid.';
      return;
    }
    const { event } = await fetchJson(`/api/events/${encodeURIComponent(ids[0])}`);
    renderDetails(event);
    message.hidden = true;
    showOwnerActions(event);
  } catch (error) {
    message.classList.add('error');
    message.textContent = error.status === 404
      ? 'This event could not be found.'
      : 'Could not load the event. Refresh the page to try again.';
  } finally {
    detail.removeAttribute('aria-busy');
  }
}

loadEvent();
