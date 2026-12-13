/** Admin console. Numbers come from /admin/stats and the management routes. */
import { api } from './api.js';
import { toast } from './toast.js';
import { requireUser, bindLogout } from './shell.js';
import { esc } from '/shared/templates/helpers.js';

bindLogout();
const user = await requireUser({ admin: true });
if (!user) throw new Error('redirect');

const root = document.querySelector('#adminMain');
let feedbackPage = 1;
const panels = {
  async overview() {
    const { data } = await api('/admin/stats');
    const max = Math.max(1, ...data.revenueByDay.map((day) => day.total));
    const bars = data.revenueByDay.map((day) => `<span title="${day._id}: ${day.total}" style="height:${Math.max(6, (day.total / max) * 100)}%"></span>`).join('');
    const templates = data.templateUsage.map((row) => `<li>${row._id || 'unknown'}: ${row.count}</li>`).join('');
    return `<h2>Overview</h2>
      <p>${data.users} users · ${data.cvs} CVs · ${data.payments} paid orders · ${data.aiCallsToday} AI calls today</p>
      <div class="chart" aria-label="Revenue by day">${bars || '<p class="muted">No revenue in the last 30 days.</p>'}</div>
      <h3>Template usage</h3><ul>${templates || '<li>None yet</li>'}</ul>
      <h3>Revenue</h3><ul>${data.revenue.map((row) => `<li>${row._id}: ${row.total} (${row.count})</li>`).join('') || '<li>None</li>'}</ul>`;
  },
  async users() {
    const { data } = await api('/admin/users?limit=50');
    const rows = data.map((row) => `<tr>
      <td>${row.name}<br><span class="muted">${row.email}</span></td>
      <td>${row.plan}</td>
      <td>${row.role}</td>
      <td><button class="btn ghost small" data-suspend="${row.id}" data-next="${row.suspended ? 'false' : 'true'}"><i class="fa-solid ${row.suspended ? 'fa-user-check' : 'fa-user-slash'}" aria-hidden="true"></i>${row.suspended ? 'Unsuspend' : 'Suspend'}</button></td>
    </tr>`).join('');
    return `<h2>Users</h2><div class="table-wrap"><table class="data"><tbody>${rows}</tbody></table></div>`;
  },
  async payments() {
    const { data } = await api('/admin/payments?limit=40');
    const rows = data.map((row) => `<tr>
      <td>${row.invoiceNumber}<br><span class="muted">${row.userEmail}</span></td>
      <td>${row.currency} ${row.amount}</td>
      <td>${row.status} / ${row.refund?.status || 'none'}</td>
      <td>${row.refund?.status === 'requested' ? `<button class="btn small" data-refund="${row.id}" data-decision="approved"><i class="fa-solid fa-check" aria-hidden="true"></i>Approve</button> <button class="btn secondary small" data-refund="${row.id}" data-decision="rejected"><i class="fa-solid fa-xmark" aria-hidden="true"></i>Reject</button>` : ''}</td>
    </tr>`).join('');
    return `<h2>Payments</h2><div class="table-wrap"><table class="data"><tbody>${rows || '<tr><td>No payments</td></tr>'}</tbody></table></div>`;
  },
  async coupons() {
    const { data } = await api('/admin/coupons');
    const rows = data.map((row) => `<li><strong>${row.code}</strong> — ${row.percentOff}% · used ${row.usedCount}${row.maxUses ? `/${row.maxUses}` : ''} · ${row.active ? 'active' : 'off'}</li>`).join('');
    return `<h2>Coupons</h2><ul>${rows}</ul>
      <form id="couponForm" class="grid-2">
        <label class="field"><span>Code</span><input name="code" type="text" required></label>
        <label class="field"><span>Percent off</span><input name="percentOff" type="number" min="1" max="100" required></label>
        <label class="field"><span>Max uses (0 = unlimited)</span><input name="maxUses" type="number" value="0"></label>
        <button class="btn" type="submit"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>Save coupon</button>
      </form>`;
  },
  async pricing() {
    const { data } = await api('/admin/pricing');
    const fields = data.plans.map((plan) => `<label class="field"><span>${plan.name} price</span><input data-plan="${plan.id}" type="number" min="0" step="0.01" value="${plan.price}"></label>`).join('');
    return `<h2>Pricing</h2>
      <label class="field"><span>Currency</span><input id="currency" type="text" value="${data.currency}" maxlength="3"></label>
      ${fields}
      <button class="btn" id="savePricing" type="button"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>Save pricing</button>`;
  },
  async templates() {
    const { data } = await api('/admin/templates');
    return `<h2>Templates</h2>` + data.map((row) => `<div class="row-actions" style="margin-bottom:8px"><strong>${row.name}</strong><button class="btn secondary small" data-template="${row.key}" data-enabled="${row.enabled ? 'false' : 'true'}"><i class="fa-solid ${row.enabled ? 'fa-eye-slash' : 'fa-eye'}" aria-hidden="true"></i>${row.enabled ? 'Disable' : 'Enable'}</button></div>`).join('');
  },
  async ai() {
    const { data, meta } = await api('/admin/ai-usage?limit=30');
    const rows = data.map((row) => `<tr><td>${row.action}</td><td>${row.email}</td><td>${row.provider}${row.fallback ? ' (fallback)' : ''}</td><td>${row.costUsd}</td></tr>`).join('');
    return `<h2>AI usage</h2><p>Estimated cost $${(meta.totals?.cost || 0).toFixed(4)} across ${meta.totals?.calls || 0} calls.</p><div class="table-wrap"><table class="data"><tbody>${rows}</tbody></table></div>`;
  },
  async feedback() {
    const { data, meta } = await api(`/admin/feedback?limit=50&page=${feedbackPage}`);
    const rows = data.map((row) => `
      <article class="card feedback-item">
        <div class="feedback-item-head">
          <div>
            <strong>${esc(row.name || 'Anonymous')}</strong>
            ${row.email ? `<a href="mailto:${esc(row.email)}">${esc(row.email)}</a>` : ''}
          </div>
          <span class="badge">${esc(row.status)}</span>
        </div>
        <p class="muted">${esc(new Date(row.createdAt).toLocaleString())} · ${row.rating}/5</p>
        <p class="feedback-message">${esc(row.message)}</p>
        <div class="row-actions">
          ${row.status === 'new' ? `<button class="btn secondary small" data-feedback="${esc(row.id)}" data-status="reviewed"><i class="fa-solid fa-check" aria-hidden="true"></i>Mark reviewed</button>` : ''}
          ${row.status !== 'archived' ? `<button class="btn ghost small" data-feedback="${esc(row.id)}" data-status="archived"><i class="fa-solid fa-box-archive" aria-hidden="true"></i>Archive</button>` : ''}
        </div>
      </article>`).join('');
    const pagination = meta.pages > 1 ? `<div class="row-actions">
      <button class="btn secondary small" data-feedback-page="previous" ${meta.page <= 1 ? 'disabled' : ''}>Previous</button>
      <span class="muted">Page ${meta.page} of ${meta.pages}</span>
      <button class="btn secondary small" data-feedback-page="next" ${meta.page >= meta.pages ? 'disabled' : ''}>Next</button>
    </div>` : '';
    return `<h2>Customer feedback</h2><p class="muted">Private messages submitted from the public feedback form.</p>${rows || '<p class="muted">No feedback submitted yet.</p>'}${pagination}`;
  },
};

async function show(name) {
  document.querySelectorAll('[data-panel]').forEach((button) => {
    button.setAttribute('aria-current', button.dataset.panel === name ? 'true' : 'false');
  });
  root.innerHTML = '<div class="skeleton"></div>';
  try {
    root.innerHTML = await panels[name]();
  } catch (err) {
    root.textContent = err.message;
  }
}

document.querySelector('.admin-nav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-panel]');
  if (button) show(button.dataset.panel);
});

root.addEventListener('click', async (event) => {
  const feedbackPageButton = event.target.closest('[data-feedback-page]');
  if (feedbackPageButton && !feedbackPageButton.disabled) {
    feedbackPage += feedbackPageButton.dataset.feedbackPage === 'next' ? 1 : -1;
    show('feedback');
    return;
  }
  const feedback = event.target.closest('[data-feedback]');
  if (feedback) {
    try {
      await api(`/admin/feedback/${feedback.dataset.feedback}`, {
        method: 'PATCH',
        json: { status: feedback.dataset.status },
      });
      show('feedback');
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }
  const suspend = event.target.closest('[data-suspend]');
  if (suspend) {
    await api(`/admin/users/${suspend.dataset.suspend}`, { method: 'PATCH', json: { suspended: suspend.dataset.next === 'true' } });
    show('users');
  }
  const refund = event.target.closest('[data-refund]');
  if (refund) {
    await api(`/admin/payments/${refund.dataset.refund}/refund`, { method: 'POST', json: { decision: refund.dataset.decision } });
    toast('Refund updated');
    show('payments');
  }
  const template = event.target.closest('[data-template]');
  if (template) {
    await api(`/admin/templates/${template.dataset.template}`, { method: 'PATCH', json: { enabled: template.dataset.enabled === 'true' } });
    show('templates');
  }
  if (event.target.id === 'savePricing') {
    const plans = [...root.querySelectorAll('[data-plan]')].map((input) => ({ id: input.dataset.plan, price: Number(input.value) }));
    await api('/admin/pricing', { method: 'PUT', json: { currency: root.querySelector('#currency').value, plans } });
    toast('Pricing saved');
  }
});

root.addEventListener('submit', async (event) => {
  if (event.target.id !== 'couponForm') return;
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api('/admin/coupons', {
      method: 'POST',
      json: { code: form.get('code'), percentOff: Number(form.get('percentOff')), maxUses: Number(form.get('maxUses')) },
    });
    toast('Coupon saved');
    show('coupons');
  } catch (err) {
    toast(err.message, 'error');
  }
});

show('overview');
