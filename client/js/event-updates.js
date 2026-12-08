import { fetchJson } from './api.js';
import { dateTime, element } from './discovery.js';
import { getCurrentUser, redirectToSignIn } from './session-nav.js';

function action(label, variant = 'secondary') {
  const button = element('button', `button button-${variant}`, label);
  button.type = 'button';
  return button;
}

function setMessage(node, text, kind) {
  node.textContent = text;
  node.classList.toggle('error', kind === 'error');
  node.classList.toggle('success', kind === 'success');
}

function statusNode() {
  const node = element('p', 'message update-status');
  node.setAttribute('role', 'status');
  return node;
}

function errorText(error, fallback) {
  return error.code && error.status < 500 ? error.message : fallback;
}

function announceTimestamp(update) {
  const meta = element('p', 'update-meta');
  meta.append('Posted ', dateTime(update.created_at));
  if (update.updated_at !== update.created_at) {
    meta.append(' · Edited ', dateTime(update.updated_at));
  }
  return meta;
}

function createField(formId, name, labelText, limit) {
  const group = element('div', 'form-field');
  const label = element('label', '', labelText);
  const input = element(name === 'title' ? 'input' : 'textarea', 'form-control');
  const error = element('p', 'field-error');
  input.id = `${formId}-${name}`;
  input.name = name;
  input.required = true;
  if (name === 'content') input.rows = 4;
  label.htmlFor = input.id;
  error.id = `${input.id}-error`;
  error.hidden = true;
  input.setAttribute('aria-describedby', error.id);
  group.append(label, input, error);
  return { name, group, input, error, limit };
}

function showErrors(fields, errors = {}) {
  let first;
  for (const { name, input, error } of fields) {
    const message = Object.hasOwn(errors, name) ? errors[name] : '';
    error.textContent = message;
    error.hidden = !message;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      first ??= input;
    } else {
      input.removeAttribute('aria-invalid');
    }
  }
  first?.focus();
}

export function createEventUpdates(event) {
  const section = element('section', 'event-updates');
  section.dataset.eventUpdates = '';
  const heading = element('h2', '', 'Event Updates');
  heading.id = `event-updates-${event.event_id}`;
  section.setAttribute('aria-labelledby', heading.id);
  const header = element('div', 'update-header');
  const post = action('Post Update', 'primary');
  post.hidden = true;
  header.append(heading, post);
  const result = statusNode();
  const empty = element('p', 'message', 'No updates yet.');
  empty.hidden = true;
  const retry = action('Retry');
  retry.hidden = true;
  const list = element('ul', 'update-list');
  list.dataset.updateList = '';
  list.setAttribute('aria-label', 'Event updates');
  const endpoint = `/api/events/${event.event_id}/updates`;
  let updates = [];
  let loaded = false;
  let canManage = false;
  let target;
  let editorTrigger;
  const originalValues = new Map();

  const form = element('form', 'card editor-section update-editor');
  form.dataset.updateForm = '';
  form.hidden = true;
  form.noValidate = true;
  form.id = `update-editor-${event.event_id}`;
  const formTitle = element('h3', '', 'Post Update');
  formTitle.id = `${form.id}-heading`;
  form.setAttribute('aria-labelledby', formTitle.id);
  const fields = [
    createField(form.id, 'title', 'Title', 120),
    createField(form.id, 'content', 'Update text', 5000),
  ];
  const formStatus = statusNode();
  const formActions = element('div', 'event-actions');
  const submit = action('Publish Update', 'primary');
  submit.type = 'submit';
  const cancel = action('Cancel');
  formActions.append(submit, cancel);
  form.append(formTitle, ...fields.map(({ group }) => group), formStatus, formActions);
  section.append(header, result, retry, form, empty, list);

  function toggleEditorControls(disabled) {
    for (const button of [post, ...list.querySelectorAll('button')]) button.disabled = disabled;
  }

  function openEditor(update, trigger) {
    target = update;
    editorTrigger = trigger;
    formTitle.textContent = update ? 'Edit Update' : 'Post Update';
    submit.textContent = update ? 'Save Changes' : 'Publish Update';
    for (const { name, input } of fields) {
      input.value = update?.[name] ?? '';
      originalValues.set(name, input.value.trim());
    }
    showErrors(fields);
    setMessage(result, '');
    setMessage(formStatus, '');
    toggleEditorControls(true);
    form.hidden = false;
    fields[0].input.focus();
  }

  function closeEditor() {
    form.hidden = true;
    toggleEditorControls(false);
    editorTrigger?.focus();
  }

  function focusUpdate(updateId) {
    (list.querySelector(`[data-update-id="${updateId}"] h3`) ?? post).focus();
  }

  function removeUpdate(update, trigger) {
    const dialog = element('dialog', 'card delete-dialog update-delete-dialog');
    const question = element('h2', '', 'Delete update?');
    question.id = `delete-update-${update.update_id}`;
    dialog.setAttribute('aria-labelledby', question.id);
    const warning = element('p', '', `“${update.title}” will be removed from this event.`);
    const status = statusNode();
    const buttons = element('div', 'event-actions');
    const keep = action('Cancel');
    const remove = action('Delete Update', 'danger');
    buttons.append(keep, remove);
    dialog.append(question, warning, status, buttons);
    document.body.append(dialog);

    keep.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', (event) => {
      if (remove.disabled) event.preventDefault();
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (trigger.isConnected) trigger.focus();
    });
    remove.addEventListener('click', async () => {
      remove.disabled = keep.disabled = true;
      setMessage(status, 'Deleting update…');
      try {
        await fetchJson(`/api/updates/${update.update_id}`, { method: 'DELETE' });
        const index = updates.findIndex(({ update_id }) => update_id === update.update_id);
        updates = updates.filter(({ update_id }) => update_id !== update.update_id);
        render();
        dialog.close();
        setMessage(result, 'Update deleted.', 'success');
        focusUpdate((updates[index] ?? updates[index - 1])?.update_id);
      } catch (error) {
        if (error.status === 401) return redirectToSignIn();
        setMessage(status, errorText(error, 'Could not delete the update. Try again.'), 'error');
        remove.disabled = keep.disabled = false;
        keep.focus();
      }
    });
    dialog.showModal();
    keep.focus();
  }

  function render() {
    const cards = updates.map((update) => {
      const card = element('li', 'card update-card');
      card.dataset.updateId = String(update.update_id);
      const title = element('h3', '', update.title);
      title.tabIndex = -1;
      card.append(title, announceTimestamp(update), element('p', 'user-text', update.content));
      if (canManage) {
        const buttons = element('div', 'event-actions');
        const edit = action('Edit Update');
        const remove = action('Delete Update', 'danger');
        edit.addEventListener('click', () => openEditor(update, edit));
        remove.addEventListener('click', () => removeUpdate(update, remove));
        buttons.append(edit, remove);
        card.append(buttons);
      }
      return card;
    });
    list.replaceChildren(...cards);
    post.hidden = !loaded || !canManage;
    empty.hidden = !loaded || updates.length > 0;
  }

  async function loadUpdates() {
    setMessage(result, 'Loading updates…');
    retry.hidden = true;
    list.setAttribute('aria-busy', 'true');
    try {
      ({ updates } = await fetchJson(endpoint));
      loaded = true;
      render();
      setMessage(result, '');
    } catch (error) {
      setMessage(result, errorText(error, 'Could not load event updates.'), 'error');
      retry.hidden = false;
    } finally {
      list.removeAttribute('aria-busy');
    }
  }

  retry.addEventListener('click', loadUpdates);
  post.addEventListener('click', () => openEditor(null, post));
  cancel.addEventListener('click', closeEditor);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const values = {};
    const errors = {};
    for (const { name, input, limit } of fields) {
      const value = input.value.trim();
      if (target && value === originalValues.get(name)) continue;
      if (!value || Array.from(value).length > limit) errors[name] = `Enter 1 to ${limit} characters.`;
      values[name] = value;
    }
    showErrors(fields, errors);
    if (Object.keys(errors).length) {
      setMessage(formStatus, 'Check the highlighted fields.', 'error');
      return;
    }
    if (!Object.keys(values).length) {
      setMessage(formStatus, 'There are no changes to save.');
      return;
    }

    submit.disabled = cancel.disabled = true;
    for (const { input } of fields) input.readOnly = true;
    setMessage(formStatus, 'Saving update…');
    try {
      const path = target ? `/api/updates/${target.update_id}` : endpoint;
      const { update } = await fetchJson(path, {
        method: target ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      updates = target
        ? updates.map((item) => item.update_id === update.update_id ? update : item)
        : [update, ...updates].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.update_id - a.update_id);
      closeEditor();
      render();
      setMessage(result, target ? 'Update saved.' : 'Update published.', 'success');
      focusUpdate(update.update_id);
    } catch (error) {
      if (error.status === 401) return redirectToSignIn();
      showErrors(fields, error.fields);
      setMessage(formStatus, errorText(error, 'Could not save the update. Try again.'), 'error');
    } finally {
      submit.disabled = cancel.disabled = false;
      for (const { input } of fields) input.readOnly = false;
    }
  });

  getCurrentUser().then((user) => {
    canManage = user?.user_id === event.creator_id;
    if (loaded && canManage) render();
  }).catch(() => {});
  loadUpdates();
  return section;
}
