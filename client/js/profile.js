import { fetchJson } from './api.js';
import { redirectToSignIn, synchronizeCurrentUser } from './session-nav.js';

const content = document.querySelector('[data-profile-content]');
const status = document.querySelector('[data-profile-status]');
const username = document.querySelector('[data-profile-username]');
const email = document.querySelector('[data-profile-email]');
const joined = document.querySelector('[data-profile-joined]');
const edit = document.querySelector('[data-profile-edit]');
const form = document.querySelector('[data-profile-form]');
const nameInput = form.elements.username;
const nameError = document.querySelector('#username-error');
const formStatus = document.querySelector('[data-profile-form-status]');
const save = form.querySelector('button[type=submit]');
const cancel = document.querySelector('[data-profile-cancel]');
const remove = document.querySelector('[data-account-delete]');
const dialog = document.querySelector('[data-account-delete-dialog]');
const deletion = dialog.querySelector('form');
const password = deletion.elements.password;
const passwordError = document.querySelector('#delete-password-error');
const deleteStatus = document.querySelector('[data-account-delete-status]');
const confirm = deletion.querySelector('button[type=submit]');
const keep = document.querySelector('[data-account-delete-cancel]');
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
let user;

function setMessage(node, text, kind) {
  node.textContent = text;
  node.classList.toggle('error', kind === 'error');
  node.classList.toggle('success', kind === 'success');
}

function showFieldError(input, output, text) {
  output.textContent = text;
  output.hidden = !text;
  if (text) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  } else {
    input.removeAttribute('aria-invalid');
  }
}

function showProfile() {
  username.textContent = user.username;
  email.textContent = user.email;
  joined.dateTime = user.created_at;
  joined.textContent = date.format(new Date(user.created_at));
}

function closeEditor() {
  form.hidden = true;
  edit.hidden = false;
  edit.focus();
}

async function loadProfile() {
  try {
    ({ user } = await fetchJson('/api/users/me'));
    showProfile();
    content.hidden = false;
    setMessage(status, '');
  } catch (error) {
    if (error.code === 'AUTH_REQUIRED') return redirectToSignIn();
    setMessage(status, 'Could not load your profile. Refresh the page to try again.', 'error');
  }
}

edit.addEventListener('click', () => {
  nameInput.value = user.username;
  showFieldError(nameInput, nameError, '');
  setMessage(formStatus, '');
  setMessage(status, '');
  edit.hidden = true;
  form.hidden = false;
  nameInput.focus();
});
cancel.addEventListener('click', closeEditor);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled) return;
  const candidate = nameInput.value.trim();
  const length = Array.from(candidate).length;
  showFieldError(nameInput, nameError, '');
  if (length < 3 || length > 30) {
    setMessage(formStatus, '');
    showFieldError(nameInput, nameError, 'Enter 3 to 30 characters.');
    return;
  }
  if (candidate === user.username) {
    setMessage(formStatus, 'There are no changes to save.');
    return;
  }

  save.disabled = cancel.disabled = remove.disabled = true;
  nameInput.readOnly = true;
  setMessage(formStatus, 'Saving your username…');
  try {
    ({ user } = await fetchJson('/api/users/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: candidate }),
    }));
    showProfile();
    synchronizeCurrentUser(user);
    closeEditor();
    setMessage(status, 'Username updated.', 'success');
  } catch (error) {
    if (error.code === 'AUTH_REQUIRED') return redirectToSignIn();
    showFieldError(nameInput, nameError, error.fields?.username ?? '');
    setMessage(formStatus, error.code && error.status < 500
      ? error.message : 'Could not save your username. Try again.', 'error');
  } finally {
    save.disabled = cancel.disabled = remove.disabled = false;
    nameInput.readOnly = false;
  }
});

remove.addEventListener('click', () => {
  deletion.reset();
  showFieldError(password, passwordError, '');
  setMessage(deleteStatus, '');
  dialog.showModal();
  keep.focus();
});
keep.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => {
  if (confirm.disabled) event.preventDefault();
});
dialog.addEventListener('close', () => {
  deletion.reset();
  remove.focus();
});

deletion.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (confirm.disabled) return;
  showFieldError(password, passwordError, '');
  if (!password.value) {
    setMessage(deleteStatus, '');
    showFieldError(password, passwordError, 'Enter your current password.');
    return;
  }
  confirm.disabled = keep.disabled = true;
  password.readOnly = true;
  setMessage(deleteStatus, 'Deleting your account…');
  try {
    await fetchJson('/api/users/me', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value }),
    });
    location.replace('/?account=deleted');
  } catch (error) {
    if (error.code === 'AUTH_REQUIRED') return redirectToSignIn();
    if (error.code === 'INVALID_CREDENTIALS') {
      setMessage(deleteStatus, '');
      showFieldError(password, passwordError, error.message);
    } else {
      setMessage(deleteStatus, error.code && error.status < 500
        ? error.message : 'Could not delete your account. Try again.', 'error');
    }
  } finally {
    confirm.disabled = keep.disabled = false;
    password.readOnly = false;
  }
});

loadProfile();
