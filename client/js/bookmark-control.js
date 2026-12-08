import { fetchJson } from './api.js';
import { bookmarkCount, element } from './discovery.js';
import { getCurrentUser, redirectToSignIn } from './session-nav.js';

export function createBookmarkControl(event, { countElement, compact = false, onRemoved } = {}) {
  let saved = event.is_bookmarked;
  let count = event.bookmark_count;
  const wrapper = element('div', compact ? 'bookmark-control compact-control' : 'bookmark-control');
  wrapper.dataset.bookmarkControl = '';
  const button = element('button', compact ? 'button bookmark-button compact' : 'button bookmark-button');
  button.type = 'button';
  button.dataset.bookmarkToggle = '';
  const icon = element('span', 'bookmark-icon');
  icon.setAttribute('aria-hidden', 'true');
  const text = element('span');
  const feedback = element('p', 'message bookmark-feedback');
  feedback.dataset.bookmarkFeedback = '';
  feedback.setAttribute('role', 'status');
  button.append(icon);
  if (!compact) button.append(text);
  wrapper.append(button, feedback);

  function render() {
    button.setAttribute('aria-pressed', String(saved));
    const label = saved ? `Remove bookmark for ${event.title}` : `Bookmark ${event.title}`;
    button.setAttribute('aria-label', label);
    button.title = label;
    text.textContent = saved ? 'Remove Bookmark' : 'Save Event';
    if (countElement) countElement.textContent = bookmarkCount(count);
  }

  function showFeedback(message, error = false) {
    feedback.classList.toggle('error', error);
    feedback.classList.toggle('success', !error);
    feedback.textContent = message;
  }

  async function changeBookmark(removing) {
    const path = `/api/events/${event.event_id}`;
    let changed = true;
    try {
      await fetchJson(`${path}/bookmark`, { method: removing ? 'DELETE' : 'POST' });
    } catch (error) {
      if (error.status !== (removing ? 404 : 409)) throw error;
      changed = false;
    }

    // Refresh from the event after writes, including changes made in another tab.
    let latest;
    try {
      ({ event: latest } = await fetchJson(path));
    } catch (error) {
      if (!removing && error.status === 404) throw error;
      if (changed) count = Math.max(0, count + (removing ? -1 : 1));
    }
    if (latest) count = latest.bookmark_count;
    saved = latest?.is_bookmarked ?? !removing;
    render();
    showFeedback(saved ? 'Event bookmarked.' : 'Bookmark removed.');
  }

  function removeBookmark() {
    const dialog = element('dialog', 'card delete-dialog bookmark-dialog');
    const title = element('h2', '', 'Remove bookmark?');
    title.id = `remove-bookmark-${event.event_id}`;
    dialog.setAttribute('aria-labelledby', title.id);
    const explanation = element('p', '', `Removing the bookmark for “${event.title}” also deletes your private note.`);
    const status = element('p', 'message');
    status.setAttribute('role', 'status');
    const actions = element('div', 'event-actions');
    const cancel = element('button', 'button button-secondary', 'Cancel');
    const remove = element('button', 'button button-danger', 'Remove Bookmark');
    cancel.type = remove.type = 'button';
    actions.append(cancel, remove);
    dialog.append(title, explanation, status, actions);
    document.body.append(dialog);

    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', (event) => {
      if (remove.disabled) event.preventDefault();
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (button.isConnected) button.focus();
    });
    remove.addEventListener('click', async () => {
      remove.disabled = cancel.disabled = true;
      status.classList.remove('error');
      status.textContent = 'Removing bookmark…';
      try {
        await changeBookmark(true);
        dialog.close();
        if (!saved) onRemoved?.();
      } catch (error) {
        if (error.status === 401) return redirectToSignIn();
        status.classList.add('error');
        status.textContent = error.status === 403 ? error.message : 'Could not remove the bookmark. Try again.';
        remove.disabled = cancel.disabled = false;
        cancel.focus();
      }
    });
    dialog.showModal();
    cancel.focus();
  }

  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    try {
      const user = await getCurrentUser();
      if (!user) return redirectToSignIn('');
      if (saved) return removeBookmark();
      showFeedback('Saving event…');
      await changeBookmark(false);
    } catch (error) {
      if (error.status === 401) return redirectToSignIn();
      showFeedback(error.status === 403 || error.status === 404 ? error.message : 'Could not save the event. Try again.', true);
    } finally {
      button.disabled = false;
    }
  });

  render();
  return wrapper;
}
