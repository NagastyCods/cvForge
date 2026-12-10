/** Session chrome for signed-in pages. */
import { api } from './api.js';
import { toast } from './toast.js';

export async function requireUser({ admin = false } = {}) {
  try {
    const { data } = await api('/auth/me');
    const user = data.user;
    if (admin && user.role !== 'admin') {
      location.href = '/dashboard';
      return null;
    }
    document.querySelectorAll('[data-admin-only]').forEach((el) => {
      el.hidden = user.role !== 'admin';
    });
    const name = document.querySelector('[data-user-name]');
    if (name) name.textContent = user.name;
    const meter = document.querySelector('[data-ai-meter]');
    if (meter) meter.textContent = `${user.ai.remaining} AI assists left today`;
    return user;
  } catch (err) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.href = `/login?next=${next}`;
    return null;
  }
}

export function bindLogout() {
  document.querySelector('[data-logout]')?.addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST', json: {} });
    } catch (err) {
      toast(err.message, 'error');
    }
    location.href = '/';
  });
}

function closeMenus() {
  document.querySelectorAll('[data-menu]').forEach((button) => {
    const nav = button.closest('header')?.querySelector('.nav');
    nav?.classList.remove('open');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', 'Open menu');
  });
}

document.querySelectorAll('[data-menu]').forEach((button) => {
  button.addEventListener('click', () => {
    const nav = button.closest('header')?.querySelector('.nav');
    if (!nav) return;
    const isOpen = nav.classList.toggle('open');
    button.setAttribute('aria-expanded', String(isOpen));
    button.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  });
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.site-header, .topbar')) closeMenus();
  if (event.target.closest('.nav a, .nav button')) closeMenus();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMenus();
});
