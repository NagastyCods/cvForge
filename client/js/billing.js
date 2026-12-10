/** Plan status, invoices, and refund requests. */
import { api } from './api.js';
import { toast } from './toast.js';
import { requireUser, bindLogout } from './shell.js';

bindLogout();
const user = await requireUser();
if (!user) throw new Error('redirect');

const status = document.querySelector('#planStatus');
const expiry = user.planExpiresAt ? ` until ${new Date(user.planExpiresAt).toLocaleDateString()}` : '';
status.textContent = user.role === 'admin'
  ? 'Admin — downloads are unlocked.'
  : `Current plan: ${user.plan}${expiry}. ${user.unlockedCvs?.length || 0} individually unlocked CV(s).`;

const { data: pricing } = await api('/payments/pricing');
const symbol = pricing.currency === 'GHS' ? 'GH₵' : `${pricing.currency} `;
document.querySelector('#plans').innerHTML = pricing.plans.filter((plan) => plan.active !== false).map((plan) => `
  <article class="card" style="padding:16px">
    <h2 style="margin:0">${plan.name}</h2>
    <p class="amount" style="font-family:var(--serif);font-size:32px;margin:8px 0">${symbol}${plan.price}</p>
    <p class="muted">${plan.description}</p>
    <a class="btn" href="/checkout?plan=${plan.id}"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>Choose ${plan.name}</a>
  </article>`).join('');

const history = await api('/payments/history');
const body = document.querySelector('#invoices');
body.innerHTML = history.data.length ? history.data.map((row) => `
  <tr>
    <td>${row.invoiceNumber || '—'}</td>
    <td>${row.planId}</td>
    <td>${row.currency} ${row.amount}</td>
    <td>${row.status}</td>
    <td>${row.refund?.status || 'none'}</td>
    <td>${row.status === 'success' && row.refund?.status === 'none' ? `<button class="btn ghost small" data-refund="${row.id}" type="button"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i>Request refund</button>` : ''}</td>
  </tr>`).join('') : '<tr><td colspan="6">No payments yet.</td></tr>';

body.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-refund]');
  if (!button) return;
  const reason = window.prompt('Why are you requesting a refund?');
  if (!reason) return;
  try {
    await api(`/payments/${button.dataset.refund}/refund-request`, { method: 'POST', json: { reason } });
    toast('Refund requested. We reply by email.');
    location.reload();
  } catch (err) {
    toast(err.message, 'error');
  }
});
