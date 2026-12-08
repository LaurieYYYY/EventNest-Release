export const filterNames = ['q', 'category', 'status', 'page'];

const eventDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function link(href, text, className) {
  const node = element('a', className, text);
  node.href = href;
  return node;
}

export function safeHttpsUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function copyFilters(params) {
  const filters = new URLSearchParams();
  for (const name of filterNames) {
    for (const value of params.getAll(name)) filters.append(name, value);
  }
  return filters;
}

export function exploreUrl(params) {
  const search = params.toString();
  return search ? `/?${search}` : '/';
}

export function statusBadge(status) {
  const badge = element('span', 'status-badge', status);
  badge.dataset.status = status;
  return badge;
}

export function dateTime(value) {
  const time = element('time', '', eventDate.format(new Date(value)));
  time.dateTime = value;
  return time;
}

export function bookmarkCount(count) {
  return `${count} ${count === 1 ? 'bookmark' : 'bookmarks'}`;
}

export function eventCover(event, loading = 'lazy') {
  const cover = element('div', 'event-cover');
  cover.setAttribute('aria-hidden', 'true');
  cover.append(element('span', 'calendar-icon'));
  const value = event.cover_image_url;
  const imageUrl = /^\/media\/[a-f0-9]{32}\.webp$/.test(value) ? value : safeHttpsUrl(value);
  if (imageUrl) {
    const image = element('img');
    image.alt = '';
    image.loading = loading;
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = imageUrl;
    cover.append(image);
  }
  return cover;
}
