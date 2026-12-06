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

document.querySelector('[data-menu]')?.addEventListener('click', () => {
  document.querySelector('.nav')?.classList.toggle('open');
});
