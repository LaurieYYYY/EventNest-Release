import { fetchJson } from './api.js';
import { element, link } from './discovery.js';
import { redirectToSignIn } from './session-nav.js';

export function ownerActions(event) {
  const actions = element('div', 'event-actions');
  const edit = link(`/event-form.html?id=${event.event_id}`, 'Edit', 'button button-secondary');
  const remove = element('button', 'button button-danger', 'Delete');
  remove.type = 'button';
  remove.addEventListener('click', () => confirmDeletion(event, remove));
  actions.append(edit, remove);
  return actions;
}

function confirmDeletion(event, trigger) {
  const dialog = element('dialog', 'card delete-dialog');
  const title = element('h2', '', 'Delete event?');
  title.id = 'delete-event-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const explanation = element('p', '', `“${event.title}” and its bookmarks and announcements will be removed.`);
  const status = element('p', 'message', '');
  status.setAttribute('role', 'status');
  const actions = element('div', 'event-actions');
  const cancel = element('button', 'button button-secondary', 'Cancel');
  const remove = element('button', 'button button-danger', 'Delete Event');
  cancel.type = remove.type = 'button';
  cancel.autofocus = true;

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (remove.disabled) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    trigger.focus();
  });
  remove.addEventListener('click', async () => {
    remove.disabled = cancel.disabled = true;
    status.classList.remove('error');
    status.textContent = 'Deleting event…';
    try {
      await fetchJson(`/api/events/${event.event_id}`, { method: 'DELETE' });
      location.assign('/my-events.html?deleted=1');
    } catch (error) {
      if (error.status === 401) return redirectToSignIn();
      status.classList.add('error');
      status.textContent = error.status === 403 || error.status === 404
        ? error.message : 'Could not delete the event. Try again.';
      remove.disabled = cancel.disabled = false;
      cancel.focus();
    }
  });

  actions.append(cancel, remove);
  dialog.append(title, explanation, status, actions);
  document.body.append(dialog);
  dialog.showModal();
  cancel.focus();
}
