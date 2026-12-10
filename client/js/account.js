/** Profile, password, data export, and account deletion. */
import { api, ensureCsrf } from './api.js';
import { toast } from './toast.js';
import { requireUser, bindLogout } from './shell.js';

bindLogout();
const user = await requireUser();
if (!user) throw new Error('redirect');

document.querySelector('#name').value = user.name;
document.querySelector('#email').value = user.email;
document.querySelector('#aiLine').textContent = `${user.ai.used} of ${user.ai.limit} AI assists used today (${user.ai.tier}).`;

document.querySelector('#profileForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await api('/users/me', { method: 'PATCH', json: { name: document.querySelector('#name').value } });
    toast('Name saved');
  } catch (err) {
    toast(err.message, 'error');
  }
});

document.querySelector('#passwordForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api('/users/me/password', {
      method: 'POST',
      json: { currentPassword: form.get('currentPassword'), newPassword: form.get('newPassword') },
    });
    toast('Password updated. Sign in again.');
    setTimeout(() => { location.href = '/login'; }, 600);
  } catch (err) {
    toast(err.message, 'error');
  }
});

document.querySelector('#exportBtn').onclick = async () => {
  try {
    await ensureCsrf();
    let response = await fetch('/api/v1/users/me/export', { credentials: 'include' });
    if (response.status === 401) {
      await api('/auth/refresh', { method: 'POST', json: {} });
      response = await fetch('/api/v1/users/me/export', { credentials: 'include' });
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error?.message || 'Could not export account data');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cvforge-export.json';
    link.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    toast(err.message, 'error');
  }
};

document.querySelector('#deleteForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api('/users/me/delete', {
      method: 'POST',
      json: { password: form.get('password'), confirmation: form.get('confirmation') },
    });
    location.href = '/';
  } catch (err) {
    toast(err.message, 'error');
  }
});
