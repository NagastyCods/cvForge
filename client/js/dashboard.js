/** CV library: create, rename, duplicate, delete, share. */
import { api } from './api.js';
import { toast } from './toast.js';
import { openModal } from './modal.js';
import { requireUser, bindLogout } from './shell.js';

const grid = document.querySelector('#cvGrid');
bindLogout();

function card(cv) {
  const el = document.createElement('article');
  el.className = 'card cv-card';
  el.innerHTML = `
    <p class="muted" style="margin:0">${cv.templateId} · ${cv.completeness}% complete</p>
    <h2></h2>
    <div class="meter" aria-hidden="true"><span style="width:${cv.completeness}%"></span></div>
    <p class="muted" style="margin:0">${cv.entitled ? 'Unlocked' : 'Preview watermark'}</p>
    <div class="row-actions">
      <a class="btn small" href="/builder?id=${cv.id}"><i class="fa-solid fa-pen" aria-hidden="true"></i>Edit</a>
      <button type="button" class="btn secondary small" data-rename><i class="fa-solid fa-i-cursor" aria-hidden="true"></i>Rename</button>
      <button type="button" class="btn secondary small" data-copy><i class="fa-regular fa-copy" aria-hidden="true"></i>Duplicate</button>
      <button type="button" class="btn secondary small" data-share><i class="fa-solid fa-share-nodes" aria-hidden="true"></i>Share</button>
      <button type="button" class="btn danger small" data-delete><i class="fa-solid fa-trash" aria-hidden="true"></i>Delete</button>
    </div>`;
  el.querySelector('h2').textContent = cv.title;
  el.querySelector('[data-rename]').onclick = () => rename(cv);
  el.querySelector('[data-copy]').onclick = () => duplicate(cv);
  el.querySelector('[data-share]').onclick = () => share(cv);
  el.querySelector('[data-delete]').onclick = () => remove(cv);
  return el;
}

async function load() {
  grid.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  const { data } = await api('/cvs');
  grid.innerHTML = '';
  if (!data.length) {
    grid.innerHTML = `<div class="card empty"><h2>No CVs yet</h2><p class="muted">Start from the sample. You can replace every line.</p><button class="btn" id="emptyCreate" type="button"><i class="fa-solid fa-plus" aria-hidden="true"></i>Create a CV</button></div>`;
    document.querySelector('#emptyCreate').onclick = create;
    return;
  }
  data.forEach((cv) => grid.append(card(cv)));
}

async function create() {
  try {
    const { data } = await api('/cvs', { method: 'POST', json: { fromSample: true } });
    location.href = `/builder?id=${data.id}`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

function rename(cv) {
  openModal('Rename CV', `<label class="field"><span>Title</span><input id="renameInput" type="text" value=""></label><button class="btn" id="renameSave" type="button"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>Save</button>`, (root) => {
    const input = root.querySelector('#renameInput');
    input.value = cv.title;
    root.querySelector('#renameSave').onclick = async () => {
      try {
        await api(`/cvs/${cv.id}`, { method: 'PATCH', json: { title: input.value, baseUpdatedAt: cv.updatedAt } });
        location.reload();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

async function duplicate(cv) {
  try {
    await api(`/cvs/${cv.id}/duplicate`, { method: 'POST', json: {} });
    toast('Copy created');
    load();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function share(cv) {
  openModal('Public link', `
    <label class="field"><span><input type="checkbox" id="pub"> Public link on</span></label>
    <label class="field"><span>Link name</span><input id="slug" type="text" placeholder="ama-mensah"></label>
    <button class="btn" id="saveShare" type="button"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>Save</button>
    <p id="shareUrl" class="muted"></p>`, (root) => {
    root.querySelector('#pub').checked = cv.isPublic;
    root.querySelector('#slug').value = cv.slug || '';
    root.querySelector('#saveShare').onclick = async () => {
      try {
        const { data } = await api(`/cvs/${cv.id}/share`, {
          method: 'POST',
          json: { isPublic: root.querySelector('#pub').checked, slug: root.querySelector('#slug').value },
        });
        root.querySelector('#shareUrl').textContent = data.url || 'Link is off.';
        if (data.url) {
          const img = document.createElement('img');
          const qr = await api(`/cvs/${cv.id}/qr`);
          img.src = qr.data.dataUrl;
          img.alt = 'QR code for the public CV';
          img.width = 180;
          root.querySelector('#shareUrl').after(img);
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function remove(cv) {
  openModal('Delete this CV?', `<p>This removes “${cv.title.replace(/[&<>]/g, '')}” and its version history.</p><button class="btn danger" id="confirmDelete" type="button"><i class="fa-solid fa-trash" aria-hidden="true"></i>Delete</button>`, (root) => {
    root.querySelector('#confirmDelete').onclick = async () => {
      await api(`/cvs/${cv.id}`, { method: 'DELETE' });
      location.reload();
    };
  });
}

document.querySelector('#newCv').addEventListener('click', create);
const user = await requireUser();
if (user) load().catch((err) => toast(err.message, 'error'));
