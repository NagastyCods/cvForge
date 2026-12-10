/** Login, register, verify, forgot, and reset. The page is chosen by body[data-page]. */
import { api, track } from './api.js';
import { toast } from './toast.js';

const page = document.body.dataset.page;
const form = document.querySelector('form');
const status = document.querySelector('#authStatus');
const resendButton = document.querySelector('#resendVerification');

function show(message) {
  if (status) status.textContent = message;
}

function nextUrl() {
  const next = new URLSearchParams(location.search).get('next');
  if (next && next.startsWith('/')) return next;
  return '/dashboard';
}

if (page === 'verify') {
  const token = new URLSearchParams(location.search).get('token');
  if (!token) show('This link is missing a token.');
  else {
    api('/auth/verify-email', { method: 'POST', json: { token } })
      .then(() => { show('Email verified. You can sign in.'); })
      .catch((err) => show(err.message));
  }
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  try {
    if (page === 'login') {
      await api('/auth/login', { method: 'POST', json: data });
      location.href = nextUrl();
      return;
    }
    if (page === 'register') {
      const result = await api('/auth/register', { method: 'POST', json: data });
      track('signup');
      show(result.data.message);
      if (resendButton) resendButton.hidden = false;
      if (result.data.devVerifyUrl) {
        const link = document.createElement('a');
        link.href = result.data.devVerifyUrl;
        link.textContent = 'Open your confirmation link';
        status?.append(document.createElement('br'), link);
      }
      return;
    }
    if (page === 'forgot') {
      const result = await api('/auth/forgot-password', { method: 'POST', json: data });
      show(result.data.message);
      if (result.data.devResetUrl) {
        const link = document.createElement('a');
        link.href = result.data.devResetUrl;
        link.textContent = 'Open your password reset link';
        status?.append(document.createElement('br'), link);
      }
      return;
    }
    if (page === 'reset') {
      data.token = new URLSearchParams(location.search).get('token');
      await api('/auth/reset-password', { method: 'POST', json: data });
      show('Password updated. Redirecting to sign in…');
      setTimeout(() => { location.href = '/login'; }, 800);
    }
  } catch (err) {
    toast(err.message, 'error');
    show(err.message);
  }
});

resendButton?.addEventListener('click', async () => {
  const email = form?.querySelector('[name="email"]')?.value || '';
  try {
    const result = await api('/auth/resend-verification', { method: 'POST', json: { email } });
    show(result.data.message);
    if (result.data.devVerifyUrl && status) {
      const link = document.createElement('a');
      link.href = result.data.devVerifyUrl;
      link.textContent = 'Open your confirmation link';
      status.append(document.createElement('br'), link);
    }
  } catch (err) {
    toast(err.message, 'error');
    show(err.message);
  }
});
