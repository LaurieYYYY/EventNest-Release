import { fetchJson } from './api.js';
import { dateTime, element, link, statusBadge } from './discovery.js';
import { ownerActions } from './manage-event.js';
import { redirectToSignIn } from './session-nav.js';

const list = document.querySelector('[data-managed-list]');
const message = document.querySelector('[data-event-status]');
const deleted = new URLSearchParams(location.search).get('deleted') === '1';

function renderEvent(event) {
  const row = element('li', 'card managed-event');
  const summary = element('div', 'managed-summary');
  const heading = element('h2');
  heading.append(link(`/event.html?id=${event.event_id}`, event.title));
  const details = element('p', 'managed-meta');
  details.append(dateTime(event.start_at), ` · ${event.location}`);
  const labels = element('div', 'card-context');
  labels.append(element('span', 'category', event.category), statusBadge(event.status));
  summary.append(heading, details, labels);
  row.append(summary, ownerActions(event));
  return row;
}

async function loadMyEvents() {
  try {
    const { events } = await fetchJson('/api/my/events');
    list.replaceChildren(...events.map(renderEvent));
    if (deleted) {
      message.classList.add('success');
      message.textContent = events.length ? 'Event deleted.' : 'Event deleted. You have no published events.';
    } else {
      message.textContent = events.length ? '' : 'You haven’t published any events yet.';
    }
  } catch (error) {
    if (error.status === 401) return redirectToSignIn();
    message.classList.add('error');
    message.textContent = 'Could not load your events. Refresh the page to try again.';
  }
}

loadMyEvents();
