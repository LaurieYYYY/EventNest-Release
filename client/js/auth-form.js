import { fetchJson } from './api.js';
import { authPage, safeDestination } from './session-nav.js';

const form = document.querySelector('[data-auth-form]');
const status = form.querySelector('[data-auth-status]');
const button = form.querySelector('button[type=submit]');
const switchLink = document.querySelector('[data-auth-switch]');
const register = form.dataset.authForm === 'register';
const params = new URLSearchParams(location.search);
const next = safeDestination(params.get('next'));
const fields = [...form.querySelectorAll('input')];
const fieldMessages = new Map(fields.map((field) => [
  field.name, document.getElementById(`${field.name}-error`),
]));
const buttonLabel = button.textContent;

switchLink.href = authPage(new URL(switchLink.href).pathname, next);
if (params.get('reason') === 'session-expired') {
  status.textContent = 'Your session expired. Sign in to continue.';
}

function showFields(messages = {}) {
  let firstInvalid;
  for (const field of fields) {
    const message = Object.hasOwn(messages, field.name) ? messages[field.name] : '';
    const output = fieldMessages.get(field.name);
    output.textContent = message;
    output.hidden = !message;
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      firstInvalid ??= field;
    } else {
      field.removeAttribute('aria-invalid');
    }
  }
  firstInvalid?.focus();
}

function validate(data) {
  const errors = {};
  const email = form.elements.email;
  if (!data.email.trim() || email.validity.typeMismatch) errors.email = 'Enter a valid email address.';
  if (!data.password) errors.password = 'Enter your password.';
  if (register) {
    const usernameLength = Array.from(data.username.trim()).length;
    if (usernameLength < 3 || usernameLength > 30) errors.username = 'Enter 3 to 30 characters.';
    if (Array.from(data.password).length < 8) errors.password = 'Enter at least 8 characters.';
  }
  if (new TextEncoder().encode(data.password).length > 72) {
    errors.password = 'Use a password that is no longer than 72 bytes.';
  }
  return errors;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const data = Object.fromEntries(new FormData(form));
  const errors = validate(data);
  showFields(errors);
  if (Object.keys(errors).length) {
    status.className = 'message error';
    status.textContent = 'Check the highlighted fields.';
    return;
  }

  button.disabled = true;
  button.textContent = register ? 'Creating account…' : 'Signing in…';
  status.className = 'message';
  status.textContent = '';
  try {
    await fetchJson(`/api/auth/${form.dataset.authForm}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    location.assign(next);
  } catch (error) {
    showFields(error.fields);
    status.className = 'message error';
    status.textContent = error.code && error.status < 500
      ? error.message
      : 'Could not connect to EventNest. Try again.';
    button.disabled = false;
    button.textContent = buttonLabel;
  }
});

button.disabled = false;
