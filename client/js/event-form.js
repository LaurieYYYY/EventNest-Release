import { fetchJson } from './api.js';
import { eventCover, safeHttpsUrl } from './discovery.js';
import { getCurrentUser, redirectToSignIn } from './session-nav.js';

const params = new URLSearchParams(location.search);
const ids = params.getAll('id');
let eventId = ids[0];
const creating = ids.length === 0;
const heading = document.querySelector('[data-editor-heading]');
const pageStatus = document.querySelector('[data-event-status]');
const form = document.querySelector('[data-event-form]');
const formStatus = document.querySelector('[data-form-status]');
const submit = form.querySelector('button[type=submit]');
const coverSource = form.querySelector('#cover-source');
const coverFile = form.elements.cover;
const coverUrl = form.elements.cover_image_url;
const coverPreview = form.querySelector('[data-cover-preview]');
const previewImage = coverPreview.querySelector('img');
const savedEventLink = form.querySelector('[data-saved-event-link]');
const fields = [...form.querySelectorAll('input[name], select[name], textarea[name]')];
const eventFields = fields.filter((field) => field !== coverFile && field !== coverUrl);
const originalValues = new Map();
const optionalFields = new Set(['join_url', 'join_email', 'capacity', 'join_notes']);
const dateFields = new Set(['start_at', 'end_at']);
let currentCover = null;
let previewUrl;

function localDateTime(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const parts = [
    date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes(),
  ].map((part) => String(part).padStart(2, '0'));
  const [month, day, hour, minute] = parts;
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

function utcFromLocal(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const year = date.getUTCFullYear();
  // Reject local times that are normalized across a daylight-saving gap.
  if (localDateTime(date) !== value || year < 1 || year > 9999) return null;
  return date.toISOString();
}

function updateParticipationFields() {
  for (const group of form.querySelectorAll('[data-join-field]')) {
    const field = group.querySelector('input');
    const active = group.dataset.joinField === form.elements.join_method.value;
    group.hidden = !active;
    field.disabled = !active;
    field.required = active && field.name !== 'capacity';
  }
}

function releasePreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
  previewImage.removeAttribute('src');
  coverPreview.hidden = true;
}

function updateCoverFields() {
  for (const group of form.querySelectorAll('[data-cover-field]')) {
    const active = group.dataset.coverField === coverSource.value;
    group.hidden = !active;
    group.querySelector('input').disabled = !active;
  }
  releasePreview();
  const file = coverFile.files[0];
  if (!coverFile.disabled && file && !fileError(file)) {
    previewUrl = URL.createObjectURL(file);
    previewImage.src = previewUrl;
    coverPreview.hidden = false;
  }
}

function fileError(file) {
  if (!file) return 'Choose an image file.';
  if (file.size > 2 * 1024 * 1024) return 'Choose an image of 2 MiB or less.';
  if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Choose a JPEG, PNG or WebP image.';
  }
  return '';
}

function showCurrentCover(url) {
  currentCover = url;
  const keep = coverSource.querySelector('option[value=keep]');
  keep.hidden = keep.disabled = !url;
  coverSource.querySelector('option[value=none]').textContent = url ? 'Remove cover' : 'No cover';
  const current = form.querySelector('[data-current-cover]');
  current.hidden = !url;
  current.querySelector('[data-current-cover-image]').replaceChildren(eventCover({ cover_image_url: url }, 'eager'));
  coverSource.value = url ? 'keep' : 'none';
  coverUrl.value = safeHttpsUrl(url) ? url : '';
  updateCoverFields();
}

function setFieldError(field, text) {
  const message = document.getElementById(`${field.name}-error`);
  message.textContent = text;
  message.hidden = !text;
  if (text) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

function showFieldErrors(errors = {}) {
  let firstInvalid;
  for (const field of fields) {
    const value = Object.hasOwn(errors, field.name) ? errors[field.name] : '';
    setFieldError(field, value);
    if (value && !field.disabled) firstInvalid ??= field;
  }
  firstInvalid?.focus();
}

function collectChanges() {
  const data = {};
  const errors = {};
  for (const field of eventFields) {
    if (field.disabled) continue;
    const { name, value } = field;
    const unchanged = Boolean(eventId) && value === originalValues.get(name);
    if (unchanged && dateFields.has(name)) continue;
    if (field.validity.badInput || field.validity.typeMismatch || field.validity.stepMismatch
      || field.validity.rangeUnderflow) {
      errors[name] = field.validationMessage;
      continue;
    }
    if (field.required && !value.trim()) {
      errors[name] = 'Complete this field.';
      continue;
    }
    if (unchanged) continue;
    if (dateFields.has(name)) {
      const instant = utcFromLocal(value);
      if (instant) data[name] = instant;
      else errors[name] = 'Enter a valid time in your local time zone.';
    } else if (name === 'capacity' && value) {
      if (Number.isSafeInteger(field.valueAsNumber)) data[name] = field.valueAsNumber;
      else errors[name] = 'Enter a positive whole number.';
    } else {
      data[name] = !value.trim() && optionalFields.has(name) ? null : value;
    }
  }
  const file = coverSource.value === 'upload' ? coverFile.files[0] : null;
  const removeCover = coverSource.value === 'none' && currentCover !== null;
  if (coverSource.value === 'upload') {
    const message = fileError(file);
    if (message) errors.cover = message;
  }
  if (coverSource.value === 'url') {
    const value = coverUrl.value.trim();
    if (!safeHttpsUrl(value)) errors.cover_image_url = 'Enter a valid HTTPS image link.';
    else if (value !== currentCover) data.cover_image_url = value;
  }
  return { data, errors, file, removeCover };
}

function setPageError(text) {
  pageStatus.classList.add('error');
  pageStatus.textContent = text;
}

function showEditHeading() {
  heading.textContent = 'Edit Event';
  document.title = 'Edit Event | EventNest';
  submit.textContent = 'Save Changes';
}

function rememberEventFields(event, submittedValues) {
  for (const field of eventFields) {
    const value = dateFields.has(field.name)
      ? localDateTime(new Date(event[field.name])) : String(event[field.name] ?? '');
    if (!submittedValues || submittedValues.get(field.name) === field.value) field.value = value;
    originalValues.set(field.name, value);
  }
}

async function loadForm() {
  try {
    const user = await getCurrentUser();
    if (!user) return redirectToSignIn();
    if (!creating) {
      showEditHeading();
      if (ids.length !== 1 || !/^\d+$/.test(eventId) || !Number.isSafeInteger(Number(eventId)) || Number(eventId) < 1) {
        setPageError('This event link is invalid.');
        return;
      }
      const { event } = await fetchJson(`/api/events/${eventId}`);
      if (event.creator_id !== user.user_id) {
        setPageError('Only the event creator can edit this event.');
        return;
      }
      rememberEventFields(event);
      showCurrentCover(event.cover_image_url);
    }
    updateParticipationFields();
    form.hidden = false;
    pageStatus.textContent = '';
  } catch (error) {
    if (error.status === 401) return redirectToSignIn();
    setPageError(error.status === 404 ? 'This event could not be found.' : 'Could not load the form. Refresh the page to try again.');
  }
}

form.elements.join_method.addEventListener('change', updateParticipationFields);
coverSource.addEventListener('change', () => {
  setFieldError(coverFile, '');
  setFieldError(coverUrl, '');
  updateCoverFields();
});
coverFile.addEventListener('change', () => {
  setFieldError(coverFile, '');
  updateCoverFields();
});
coverUrl.addEventListener('input', () => setFieldError(coverUrl, ''));
previewImage.addEventListener('error', () => { coverPreview.hidden = true; });
window.addEventListener('pagehide', releasePreview);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) updateCoverFields();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  const { data, errors, file, removeCover } = collectChanges();
  showFieldErrors(errors);
  if (Object.keys(errors).length) {
    formStatus.className = 'message error';
    formStatus.textContent = 'Check the highlighted fields.';
    return;
  }
  const changes = Object.keys(data);
  if (eventId && !changes.length && !file && !removeCover) {
    formStatus.className = 'message';
    formStatus.textContent = 'There are no changes to save.';
    return;
  }

  submit.disabled = true;
  const originalLabel = submit.textContent;
  submit.textContent = 'Saving…';
  formStatus.className = 'message';
  formStatus.textContent = 'Saving event…';
  const submittedValues = new Map(eventFields.map((field) => [field.name, field.value]));
  let savedEventFields = false;
  let createdEvent = false;
  let changingCover = false;
  try {
    if (!eventId || changes.length) {
      const { event: saved } = await fetchJson(eventId ? `/api/events/${eventId}` : '/api/events', {
        method: eventId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      createdEvent = !eventId;
      eventId = saved.event_id;
      savedEventFields = true;
      rememberEventFields(saved, submittedValues);
    }
    if (file || removeCover) {
      changingCover = true;
      formStatus.textContent = file ? 'Uploading cover…' : 'Removing cover…';
      const body = file ? new FormData() : undefined;
      if (file) body.append('cover', file);
      await fetchJson(`/api/events/${eventId}/cover`, { method: file ? 'POST' : 'DELETE', body });
    }
    let result = 'edited';
    if (creating) result = 'created';
    else if (!changes.length && removeCover) result = 'cover-removed';
    else if (!changes.length || (changes.length === 1 && changes[0] === 'cover_image_url')) result = 'cover-updated';
    location.assign(`/event.html?id=${eventId}&saved=${result}`);
  } catch (error) {
    formStatus.className = 'message error';
    submit.textContent = originalLabel;
    submit.disabled = false;
    if (changingCover) {
      if (createdEvent) {
        history.replaceState(null, '', `/event-form.html?id=${eventId}`);
        showEditHeading();
      }
      const savedMessage = createdEvent ? 'Event created. ' : savedEventFields ? 'Event changes saved. ' : '';
      const failedMessage = file ? 'Cover upload failed.' : 'Cover removal failed.';
      if (savedEventFields || error.status === 401) {
        savedEventLink.href = error.status === 401 ? `/event-form.html?id=${eventId}` : `/event.html?id=${eventId}`;
        savedEventLink.textContent = error.status === 401 ? 'Sign in to edit event' : 'View saved event';
        savedEventLink.hidden = false;
      }
      const detail = error.status === 401 ? 'Sign in again to retry.'
        : error.code && error.status < 500 && !file ? error.message : 'Try saving again.';
      formStatus.textContent = `${savedMessage}${failedMessage} ${detail}`;
      if (file && error.code && error.status < 500 && error.status !== 401) showFieldErrors({ cover: error.message });
      return;
    }
    if (error.status === 401) return redirectToSignIn();
    showFieldErrors(error.fields);
    formStatus.textContent = error.code && error.status < 500 ? error.message : 'Could not save the event. Try again.';
  }
});

loadForm();
