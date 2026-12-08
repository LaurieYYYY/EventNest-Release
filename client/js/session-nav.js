import { fetchJson } from './api.js';

const authPaths = new Set(['/login.html', '/register.html']);

export function safeDestination(value) {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  let url;
  try {
    url = new URL(value, location.origin);
  } catch {
    return '/';
  }
  if (url.origin !== location.origin || url.pathname.startsWith('//') || authPaths.has(url.pathname)) return '/';
  return url.pathname + url.search + url.hash;
}

export function authPage(path, next, reason) {
  const url = new URL(path, location.origin);
  if (next && next !== '/') url.searchParams.set('next', next);
  if (reason) url.searchParams.set('reason', reason);
  return url.pathname + url.search;
}

let currentUser;
export function getCurrentUser() {
  currentUser ??= fetchJson('/api/auth/me').then(({ user }) => user);
  return currentUser;
}

export function synchronizeCurrentUser(user) {
  currentUser = Promise.resolve(user);
  const username = document.querySelector('[data-auth-user]');
  if (username) username.textContent = user.username;
}

export function redirectToSignIn(reason = 'session-expired') {
  const next = location.pathname + location.search + location.hash;
  location.assign(authPage('/login.html', next, reason));
}

async function updateNavigation(actions) {
  const guest = actions.querySelector('[data-auth-guest]');
  const signedIn = actions.querySelector('[data-auth-signed-in]');
  const username = actions.querySelector('[data-auth-user]');
  const signOut = actions.querySelector('button');
  const status = actions.querySelector('[data-auth-nav-status]');
  const locationPath = location.pathname + location.search + location.hash;
  const next = authPaths.has(location.pathname)
    ? safeDestination(new URLSearchParams(location.search).get('next'))
    : locationPath;
  for (const link of guest.querySelectorAll('a')) {
    link.href = authPage(new URL(link.href).pathname, next);
  }

  try {
    const requestedUser = getCurrentUser();
    const user = await requestedUser;
    if (!user) return;
    if (currentUser === requestedUser) username.textContent = user.username;
    guest.hidden = true;
    signedIn.hidden = false;
  } catch {
    status.textContent = 'Could not check sign-in status. Try refreshing the page.';
    return;
  }

  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    status.textContent = 'Signing out…';
    try {
      await fetchJson('/api/auth/logout', { method: 'POST' });
      location.reload();
    } catch (error) {
      if (error.status === 401) {
        location.assign(authPage('/login.html', next, 'session-expired'));
        return;
      }
      status.textContent = error.status === 403
        ? error.message
        : 'Could not sign out. Try again.';
      signOut.disabled = false;
    }
  });
}

const actions = document.querySelector('[data-auth-actions]');
if (actions) updateNavigation(actions);
