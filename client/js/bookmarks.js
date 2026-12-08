import { fetchJson } from './api.js';
import { createBookmarkControl } from './bookmark-control.js';
import { bookmarkCount, dateTime, element, eventCover, link, statusBadge } from './discovery.js';
import { redirectToSignIn } from './session-nav.js';

const list = document.querySelector('[data-bookmark-list]');
const message = document.querySelector('[data-bookmark-status]');
const heading = document.querySelector('#bookmarks-title');

function statusText(node, text, state) {
  node.classList.toggle('error', state === 'error');
  node.classList.toggle('success', state === 'success');
  node.textContent = text;
}

function renderBookmark(bookmark) {
  const { event } = bookmark;
  const card = element('li', 'card event-card saved-card');
  const body = element('div', 'event-card-body');
  const title = element('h2');
  title.append(link(`/event.html?id=${event.event_id}`, event.title));
  const starts = element('p', 'event-date');
  starts.append(dateTime(event.start_at));
  const count = element('span', 'bookmark-count', bookmarkCount(event.bookmark_count));
  const context = element('div', 'card-context');
  context.append(statusBadge(event.status), count);
  body.append(element('p', 'category', event.category), title, starts,
    element('p', 'event-location', event.location), context);

  const notePanel = element('section', 'bookmark-note');
  const noteHeading = element('h3', '', 'Private note');
  const note = element('p', 'bookmark-note-text');
  const edit = element('button', 'button button-secondary', 'Edit Note');
  edit.type = 'button';
  edit.setAttribute('aria-expanded', 'false');

  const form = element('form', 'bookmark-note-editor');
  form.id = `note-editor-${event.event_id}`;
  form.hidden = true;
  edit.setAttribute('aria-controls', form.id);
  const field = element('div', 'form-field');
  const label = element('label', '', 'Edit private note');
  const input = element('textarea', 'form-control');
  input.name = 'note';
  input.id = `note-${event.event_id}`;
  input.rows = 4;
  label.htmlFor = input.id;
  const countHint = element('p', 'field-help');
  countHint.id = `note-length-${event.event_id}`;
  const feedback = element('p', 'message bookmark-feedback');
  feedback.id = `note-feedback-${event.event_id}`;
  feedback.setAttribute('role', 'status');
  input.setAttribute('aria-describedby', `${countHint.id} ${feedback.id}`);
  field.append(label, input, countHint);
  const actions = element('div', 'event-actions');
  const save = element('button', 'button button-primary', 'Save Note');
  save.type = 'submit';
  const cancel = element('button', 'button button-secondary', 'Cancel');
  cancel.type = 'button';
  actions.append(save, cancel);
  form.append(field, actions);
  notePanel.append(noteHeading, note, edit, form, feedback);
  body.append(notePanel);

  const removal = createBookmarkControl(event, {
    countElement: count,
    onRemoved: () => {
      const focusTarget = card.nextElementSibling ?? card.previousElementSibling;
      card.remove();
      statusText(message, list.children.length ? 'Bookmark removed.' : 'Bookmark removed. You have no bookmarked events.', 'success');
      (focusTarget?.querySelector('h2 a') ?? heading).focus();
    },
  });
  const remove = removal.querySelector('button');
  body.append(removal);
  card.append(eventCover(event), body);
  let savedNote = bookmark.note;

  function showNote() {
    note.textContent = savedNote || 'No note yet.';
    note.classList.toggle('field-help', !savedNote);
  }

  function showLength() {
    const length = Array.from(input.value).length;
    countHint.textContent = `${length} / 500 characters`;
    return length;
  }

  function setEditing(editing) {
    edit.setAttribute('aria-expanded', String(editing));
    note.hidden = edit.hidden = editing;
    form.hidden = !editing;
    input.removeAttribute('aria-invalid');
    if (editing) {
      input.value = savedNote;
      showLength();
      input.focus();
    } else {
      edit.focus();
    }
  }

  edit.addEventListener('click', () => {
    statusText(feedback, '');
    setEditing(true);
  });
  input.addEventListener('input', showLength);
  cancel.addEventListener('click', () => {
    statusText(feedback, '');
    setEditing(false);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    if (showLength() > 500) {
      input.setAttribute('aria-invalid', 'true');
      statusText(feedback, 'Use no more than 500 characters.', 'error');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    save.disabled = cancel.disabled = remove.disabled = true;
    input.readOnly = true;
    statusText(feedback, 'Saving your private note…');
    try {
      const { bookmark: updated } = await fetchJson(`/api/bookmarks/${bookmark.event_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: input.value }),
      });
      savedNote = updated.note;
      showNote();
      setEditing(false);
      statusText(feedback, 'Private note saved.', 'success');
    } catch (error) {
      if (error.status === 401) return redirectToSignIn();
      statusText(feedback, error.status === 404 || error.status === 403
        ? error.message : 'Could not save the note. Try again.', 'error');
      input.focus();
    } finally {
      save.disabled = cancel.disabled = remove.disabled = false;
      input.readOnly = false;
    }
  });
  showNote();
  return card;
}

async function loadBookmarks() {
  try {
    const { bookmarks } = await fetchJson('/api/bookmarks');
    list.replaceChildren(...bookmarks.map(renderBookmark));
    if (bookmarks.length) {
      statusText(message, '');
    } else {
      statusText(message, 'No bookmarks yet.');
      message.append(' ', link('/', 'Explore events'));
    }
  } catch (error) {
    if (error.status === 401) return redirectToSignIn();
    statusText(message, 'Could not load your bookmarks. Refresh the page to try again.', 'error');
  } finally {
    list.removeAttribute('aria-busy');
  }
}

loadBookmarks();
