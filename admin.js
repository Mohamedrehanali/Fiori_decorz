'use strict';

const API_URL = '/api/admin-api';
const DEMO_DATA_KEY = 'fiori_demo_data';
const DEMO_SESSION_KEY = 'fiori_demo_active';
const PREVIEW_DATA_KEY = 'fiori_preview_data';

const MAX_FILE_BYTES = 3 * 1024 * 1024;
const ALLOWED_IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif|svg)$/i;
const ALLOWED_VIDEO_EXT = /\.(mp4|webm)$/i;

function isLocalOrPreviewHost() {
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  return false;
}

const DEFAULT_COLOURS = {
  lavenderPrimary: '#8b6fc9',
  lavenderSoft: '#ece4fa',
  lavenderDeep: '#4a3575',
  white: '#ffffff',
  textDark: '#2f224b',
};

let appData = null;
let isDemoMode = false;
let hasUnsavedChanges = false;
let dragPhotoIndex = null;
let dragVideoIndex = null;

// Pending binary uploads keyed by repo path: { base64, previewUrl }
const pendingUploads = new Map();
// Session-local preview URLs kept after save so newly uploaded media displays before CDN rebuild
const savedPreviewCache = new Map();
const selectedPhotoIndices = new Set();

function showStatus(message, type = 'success') {
  const banner = document.getElementById('status-banner');
  banner.textContent = message;
  banner.className = `status-banner glass-card ${type === 'error' ? 'is-error' : 'is-success'}`;
  banner.hidden = false;
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideStatus() {
  document.getElementById('status-banner').hidden = true;
}

function markDirty() {
  hasUnsavedChanges = true;
  const badge = document.getElementById('dirty-badge');
  if (badge) badge.hidden = false;
  updateDashboardStats();
}

function clearDirty() {
  hasUnsavedChanges = false;
  const badge = document.getElementById('dirty-badge');
  if (badge) badge.hidden = true;
}

function setSavingState(isSaving) {
  ['save-top-btn', 'save-bottom-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.disabled = isSaving;
    btn.textContent = isSaving ? 'Saving...' : 'Save Changes';
  });
}

function applyAdminColours(colours = {}) {
  const root = document.documentElement;
  if (colours.lavenderPrimary) root.style.setProperty('--lavender-primary', colours.lavenderPrimary);
  if (colours.lavenderSoft) root.style.setProperty('--lavender-soft', colours.lavenderSoft);
  if (colours.lavenderDeep) root.style.setProperty('--lavender-deep', colours.lavenderDeep);
  if (colours.white) root.style.setProperty('--white', colours.white);
  if (colours.textDark) root.style.setProperty('--text-dark', colours.textDark);
}

function showLoginView() {
  document.getElementById('login-view').hidden = false;
  document.getElementById('editor-view').hidden = true;
  document.getElementById('logout-btn').hidden = true;
  document.getElementById('save-top-btn').hidden = true;
  document.getElementById('preview-top-btn').hidden = true;
  document.getElementById('view-site-link').hidden = true;
  document.getElementById('demo-badge').hidden = true;
  document.getElementById('reset-demo-btn').hidden = true;
  document.getElementById('dirty-badge').hidden = true;
  document.getElementById('view-site-link').href = 'index.html';
  document.getElementById('view-site-link').textContent = 'View Site';
}

function showEditorView() {
  document.getElementById('login-view').hidden = true;
  document.getElementById('editor-view').hidden = false;
  document.getElementById('logout-btn').hidden = false;
  document.getElementById('save-top-btn').hidden = false;
  document.getElementById('preview-top-btn').hidden = false;
  document.getElementById('view-site-link').hidden = false;
  document.getElementById('demo-badge').hidden = !isDemoMode;
  document.getElementById('reset-demo-btn').hidden = !isDemoMode;
  document.getElementById('view-site-link').href = isDemoMode ? 'index.html?demo=1' : 'index.html';
  document.getElementById('view-site-link').textContent = isDemoMode ? 'Preview Site' : 'View Site';
}

async function callAdminApi(payload, method = 'POST') {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {},
  };
  if (method !== 'GET') {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(payload);
  }
  const res = await fetch(API_URL, options);
  const text = await res.text();
  let result = {};
  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    result = {};
  }
  if (!res.ok) {
    const err = new Error(
      result.error || (res.status === 413 ? 'Upload is too large for one save. Upload fewer or smaller files at once.' : `Request failed (${res.status})`)
    );
    err.status = res.status;
    throw err;
  }
  return result;
}

function updateDashboardStats() {
  if (!appData) return;
  const projectsCount = (appData.projects || []).length;
  const videosCount = (appData.videos || []).length;
  const servicesCount = (appData.services || []).length;

  document.getElementById('stat-projects').textContent = String(projectsCount);
  document.getElementById('stat-photos').textContent = String(projectsCount);
  document.getElementById('stat-videos').textContent = String(videosCount);
  document.getElementById('stat-services').textContent = String(servicesCount);

  const updatedEl = document.getElementById('stat-updated');
  const lastUpdated = appData.meta?.lastUpdated;
  if (lastUpdated) {
    const formatted = new Date(lastUpdated).toLocaleString();
    updatedEl.textContent = `Last published: ${formatted}${hasUnsavedChanges ? ' • You have unsaved changes' : ''}`;
  } else {
    updatedEl.textContent = hasUnsavedChanges
      ? 'You have unsaved changes (not yet published).'
      : 'Last published: Ready to edit';
  }
}

function populateForm(data) {
  appData = structuredClone(data);
  if (!Array.isArray(appData.projects)) appData.projects = [];
  if (!Array.isArray(appData.videos)) appData.videos = [];
  if (!Array.isArray(appData.services)) appData.services = [];
  if (!appData.site) appData.site = {};
  if (!Array.isArray(appData.site.bookingSteps)) appData.site.bookingSteps = [];

  const colours = { ...DEFAULT_COLOURS, ...(appData.colours || {}) };
  appData.colours = colours;
  applyAdminColours(colours);

  Object.keys(DEFAULT_COLOURS).forEach((key) => {
    const colInput = document.getElementById(`col-${key}`);
    const hexInput = document.getElementById(`hex-${key}`);
    if (colInput && hexInput) {
      colInput.value = colours[key];
      hexInput.value = colours[key];
    }
  });

  const c = appData.contacts || {};
  document.getElementById('contact-phone').value = c.phone || '';
  document.getElementById('contact-whatsapp').value = c.whatsapp || '';
  document.getElementById('contact-instagram').value = c.instagram || '';
  document.getElementById('contact-instagramUrl').value = c.instagramUrl || '';

  const s = appData.site;
  document.getElementById('site-brandName').value = s.brandName || '';
  document.getElementById('site-tagline').value = s.tagline || '';
  document.getElementById('site-ctaText').value = s.ctaText || '';
  document.getElementById('site-aboutTitle').value = s.aboutTitle || '';
  document.getElementById('site-heroSubtitle').value = s.heroSubtitle || '';
  document.getElementById('site-aboutText').value = s.aboutText || '';
  document.getElementById('site-bookingTitle').value = s.bookingTitle || '';

  renderServicesEditor();
  renderBookingEditor();
  renderPhotosEditor();
  renderVideosEditor();
  updateDashboardStats();
}

function moveArrayItem(arr, fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= arr.length || toIdx >= arr.length) return;
  const [moved] = arr.splice(fromIdx, 1);
  arr.splice(toIdx, 0, moved);
}

function renderServicesEditor() {
  const container = document.getElementById('admin-services-list');
  container.innerHTML = '';
  appData.services.forEach((svc, idx) => {
    const card = document.createElement('div');
    card.className = 'sub-card';
    card.innerHTML = `
      <div class="item-toolbar">
        <strong>Service ${idx + 1}</strong>
        <button type="button" class="btn btn-danger btn-xs" data-remove-service="${idx}">Delete Service</button>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>Title</span>
          <input type="text" data-svc-field="title" data-idx="${idx}" value="${escapeAttr(svc.title)}" />
        </label>
        <label class="field">
          <span>Tag</span>
          <input type="text" data-svc-field="tag" data-idx="${idx}" value="${escapeAttr(svc.tag || '')}" />
        </label>
      </div>
      <label class="field">
        <span>Description</span>
        <textarea rows="2" data-svc-field="description" data-idx="${idx}">${escapeHtml(svc.description || '')}</textarea>
      </label>
    `;
    container.appendChild(card);
  });

  container.querySelectorAll('[data-svc-field]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const i = Number(e.target.dataset.idx);
      const field = e.target.dataset.svcField;
      appData.services[i][field] = e.target.value;
      markDirty();
    });
  });

  container.querySelectorAll('[data-remove-service]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.removeService);
      appData.services.splice(idx, 1);
      renderServicesEditor();
      markDirty();
    });
  });
}

function renderBookingEditor() {
  const container = document.getElementById('admin-booking-list');
  container.innerHTML = '';
  const steps = appData.site.bookingSteps;
  steps.forEach((step, idx) => {
    const card = document.createElement('div');
    card.className = 'sub-card';
    card.innerHTML = `
      <div class="item-toolbar">
        <strong>Step ${idx + 1}</strong>
        <button type="button" class="btn btn-danger btn-xs" data-remove-step="${idx}">Delete Step</button>
      </div>
      <div class="form-grid">
        <label class="field">
          <span>Step Number</span>
          <input type="text" data-step-field="step" data-idx="${idx}" value="${escapeAttr(step.step || `0${idx + 1}`)}" />
        </label>
        <label class="field">
          <span>Title</span>
          <input type="text" data-step-field="title" data-idx="${idx}" value="${escapeAttr(step.title || '')}" />
        </label>
      </div>
      <label class="field">
        <span>Description</span>
        <textarea rows="2" data-step-field="description" data-idx="${idx}">${escapeHtml(step.description || '')}</textarea>
      </label>
    `;
    container.appendChild(card);
  });

  container.querySelectorAll('[data-step-field]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const i = Number(e.target.dataset.idx);
      const field = e.target.dataset.stepField;
      appData.site.bookingSteps[i][field] = e.target.value;
      markDirty();
    });
  });

  container.querySelectorAll('[data-remove-step]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.removeStep);
      appData.site.bookingSteps.splice(idx, 1);
      renderBookingEditor();
      markDirty();
    });
  });
}

function renderPhotosEditor() {
  const grid = document.getElementById('admin-photos-grid');
  grid.innerHTML = '';
  const photos = appData.projects;

  if (!photos.length) {
    grid.innerHTML = '<p class="admin-help">No project photos yet. Use "Add Multiple Photos" above to upload.</p>';
    updateDashboardStats();
    return;
  }

  photos.forEach((photo, idx) => {
    const isSelected = selectedPhotoIndices.has(idx);
    const pending = pendingUploads.get(photo.src);
    const previewSrc = pending
      ? pending.previewUrl
      : savedPreviewCache.get(photo.src) || photo.src;

    const card = document.createElement('div');
    card.className = `photo-item${isSelected ? ' is-selected' : ''}`;
    card.draggable = true;
    card.dataset.idx = String(idx);

    card.innerHTML = `
      <div class="item-toolbar">
        <label class="checkbox-row" style="margin-top: 0;">
          <input type="checkbox" data-photo-select="${idx}" ${isSelected ? 'checked' : ''} />
          <span>Select</span>
        </label>
        <div class="order-controls">
          <button type="button" class="btn btn-glass btn-xs" data-photo-move="-1" data-idx="${idx}" aria-label="Move photo left" ${idx === 0 ? 'disabled' : ''}>&#8592;</button>
          <button type="button" class="btn btn-glass btn-xs" data-photo-move="1" data-idx="${idx}" aria-label="Move photo right" ${idx === photos.length - 1 ? 'disabled' : ''}>&#8594;</button>
          <button type="button" class="btn btn-danger btn-xs" data-photo-delete="${idx}">Delete</button>
        </div>
      </div>
      <div class="photo-thumb-wrap">
        <img src="${escapeAttr(previewSrc)}" alt="${escapeAttr(photo.alt || 'Project photo')}" />
      </div>
      <label class="field">
        <span>Caption (${pending ? 'Pending Upload' : 'Saved'})</span>
        <input type="text" data-photo-field="caption" data-idx="${idx}" value="${escapeAttr(photo.caption || '')}" />
      </label>
      <label class="field">
        <span>Description / Alt Text</span>
        <input type="text" data-photo-field="alt" data-idx="${idx}" value="${escapeAttr(photo.alt || '')}" />
      </label>
    `;

    card.addEventListener('dragstart', () => {
      dragPhotoIndex = idx;
      card.classList.add('is-dragging');
    });
    card.addEventListener('dragend', () => {
      dragPhotoIndex = null;
      card.classList.remove('is-dragging');
      grid.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
    });
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (dragPhotoIndex !== null && dragPhotoIndex !== idx) {
        card.classList.add('is-drag-over');
      }
    });
    card.addEventListener('dragleave', () => card.classList.remove('is-drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('is-drag-over');
      if (dragPhotoIndex === null || dragPhotoIndex === idx) return;
      moveArrayItem(appData.projects, dragPhotoIndex, idx);
      selectedPhotoIndices.clear();
      renderPhotosEditor();
      markDirty();
    });

    grid.appendChild(card);

    const thumbImg = card.querySelector('.photo-thumb-wrap img');
    if (thumbImg && photo.src && !photo.src.startsWith('data:') && !photo.src.startsWith('http')) {
      let retried = false;
      thumbImg.addEventListener('error', () => {
        if (retried) return;
        retried = true;
        thumbImg.src = `/api/admin-api?action=public-media&path=${encodeURIComponent(photo.src)}`;
      });
    }
  });

  grid.querySelectorAll('[data-photo-select]').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const idx = Number(e.target.dataset.photoSelect);
      if (e.target.checked) selectedPhotoIndices.add(idx);
      else selectedPhotoIndices.delete(idx);
      renderPhotosEditor();
    });
  });

  grid.querySelectorAll('[data-photo-move]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.idx);
      const delta = Number(e.target.dataset.photoMove);
      moveArrayItem(appData.projects, idx, idx + delta);
      selectedPhotoIndices.clear();
      renderPhotosEditor();
      markDirty();
    });
  });

  grid.querySelectorAll('[data-photo-delete]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.photoDelete);
      appData.projects.splice(idx, 1);
      selectedPhotoIndices.clear();
      renderPhotosEditor();
      markDirty();
    });
  });

  grid.querySelectorAll('[data-photo-field]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.photoField;
      appData.projects[idx][field] = e.target.value;
      markDirty();
    });
  });

  updateDashboardStats();
}

function getYouTubeEmbedUrl(url) {
  if (!url) return '';
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{6,})/);
  return m ? `https://www.youtube.com/embed/${m[1]}` : '';
}

function renderVideoPreviewMarkup(vid) {
  const srcPending = pendingUploads.get(vid.src);
  const posterPending = pendingUploads.get(vid.poster);
  const effectiveSrc = srcPending
    ? srcPending.previewUrl
    : savedPreviewCache.get(vid.src) || vid.src;
  const effectivePoster = posterPending
    ? posterPending.previewUrl
    : savedPreviewCache.get(vid.poster) || vid.poster;
  const ytUrl = getYouTubeEmbedUrl(effectiveSrc);

  if (ytUrl) {
    return `<iframe src="${escapeAttr(ytUrl)}" title="${escapeAttr(vid.title || 'Video preview')}" allowfullscreen></iframe>`;
  }
  if (effectiveSrc) {
    return `<video controls preload="metadata" ${effectivePoster ? `poster="${escapeAttr(effectivePoster)}"` : ''}><source src="${escapeAttr(effectiveSrc)}" /></video>`;
  }
  if (effectivePoster) {
    return `<img src="${escapeAttr(effectivePoster)}" alt="${escapeAttr(vid.title || 'Thumbnail')}" />`;
  }
  return '<p class="admin-help" style="padding: 1rem;">No video or thumbnail selected yet.</p>';
}

function renderVideosEditor() {
  const list = document.getElementById('admin-videos-list');
  list.innerHTML = '';
  const videos = appData.videos;

  if (!videos.length) {
    list.innerHTML = '<p class="admin-help">No videos yet. Click "+ Add Video" to add one.</p>';
    updateDashboardStats();
    return;
  }

  videos.forEach((vid, idx) => {
    const card = document.createElement('div');
    card.className = 'sub-card';
    card.draggable = true;

    card.innerHTML = `
      <div class="item-toolbar">
        <strong>Video ${idx + 1}</strong>
        <div class="order-controls">
          <button type="button" class="btn btn-glass btn-xs" data-vid-move="-1" data-idx="${idx}" aria-label="Move video up" ${idx === 0 ? 'disabled' : ''}>&#8593;</button>
          <button type="button" class="btn btn-glass btn-xs" data-vid-move="1" data-idx="${idx}" aria-label="Move video down" ${idx === videos.length - 1 ? 'disabled' : ''}>&#8595;</button>
          <button type="button" class="btn btn-danger btn-xs" data-remove-video="${idx}">Delete Video</button>
        </div>
      </div>

      <div class="video-preview-box">${renderVideoPreviewMarkup(vid)}</div>

      <div class="form-grid">
        <label class="field">
          <span>Video Title</span>
          <input type="text" data-vid-field="title" data-idx="${idx}" value="${escapeAttr(vid.title || '')}" />
        </label>
        <label class="field">
          <span>MP4 Path or YouTube URL</span>
          <input type="text" data-vid-field="src" data-idx="${idx}" value="${escapeAttr(vid.src || '')}" placeholder="https://youtube.com/... or upload MP4 below" />
        </label>
        <label class="field">
          <span>Thumbnail Path</span>
          <input type="text" data-vid-field="poster" data-idx="${idx}" value="${escapeAttr(vid.poster || '')}" />
        </label>
        <label class="field">
          <span>Description / Note</span>
          <input type="text" data-vid-field="note" data-idx="${idx}" value="${escapeAttr(vid.note || '')}" />
        </label>
      </div>

      <div class="bulk-actions">
        <label class="btn btn-glass btn-xs upload-btn">
          Upload MP4 / WebM
          <input type="file" accept="video/mp4,video/webm" data-vid-upload="${idx}" hidden />
        </label>
        <label class="btn btn-glass btn-xs upload-btn">
          Upload Custom Thumbnail
          <input type="file" accept="image/jpeg,image/png,image/webp" data-thumb-upload="${idx}" hidden />
        </label>
      </div>
    `;

    card.addEventListener('dragstart', () => {
      dragVideoIndex = idx;
      card.classList.add('is-dragging');
    });
    card.addEventListener('dragend', () => {
      dragVideoIndex = null;
      card.classList.remove('is-dragging');
      list.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
    });
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (dragVideoIndex !== null && dragVideoIndex !== idx) {
        card.classList.add('is-drag-over');
      }
    });
    card.addEventListener('dragleave', () => card.classList.remove('is-drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('is-drag-over');
      if (dragVideoIndex === null || dragVideoIndex === idx) return;
      moveArrayItem(appData.videos, dragVideoIndex, idx);
      renderVideosEditor();
      markDirty();
    });

    list.appendChild(card);
  });

  list.querySelectorAll('[data-vid-field]').forEach((el) => {
    el.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.vidField;
      appData.videos[idx][field] = e.target.value;
      markDirty();
      if (field === 'src' || field === 'poster') {
        const previewBox = el.closest('.sub-card').querySelector('.video-preview-box');
        if (previewBox) previewBox.innerHTML = renderVideoPreviewMarkup(appData.videos[idx]);
      }
    });
  });

  list.querySelectorAll('[data-vid-upload]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const idx = Number(e.target.dataset.vidUpload);
      const file = e.target.files?.[0];
      if (!file) return;
      if (!ALLOWED_VIDEO_EXT.test(file.name) || file.size > MAX_FILE_BYTES) {
        showStatus('Please choose an MP4 or WebM video under 3 MB.', 'error');
        return;
      }
      const { base64, previewUrl } = await fileToBase64(file);
      const path = `assets/videos/${sanitizeFilename(file.name, '.mp4')}`;
      pendingUploads.set(path, { base64, previewUrl });
      appData.videos[idx].src = path;
      renderVideosEditor();
      markDirty();
      showStatus(`Attached video "${file.name}". Click "Save Changes" to publish.`);
    });
  });

  list.querySelectorAll('[data-thumb-upload]').forEach((input) => {
    input.addEventListener('change', async (e) => {
      const idx = Number(e.target.dataset.thumbUpload);
      const file = e.target.files?.[0];
      if (!file) return;
      if (!ALLOWED_IMAGE_EXT.test(file.name) || file.size > MAX_FILE_BYTES) {
        showStatus('Please choose a JPG, PNG, or WebP thumbnail under 3 MB.', 'error');
        return;
      }
      const { base64, previewUrl } = await fileToBase64(file);
      const path = `assets/videos/${sanitizeFilename(file.name, '.jpg')}`;
      pendingUploads.set(path, { base64, previewUrl });
      appData.videos[idx].poster = path;
      renderVideosEditor();
      markDirty();
      showStatus(`Attached thumbnail "${file.name}". Click "Save Changes" to publish.`);
    });
  });

  list.querySelectorAll('[data-vid-move]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.idx);
      const delta = Number(e.target.dataset.vidMove);
      moveArrayItem(appData.videos, idx, idx + delta);
      renderVideosEditor();
      markDirty();
    });
  });

  list.querySelectorAll('[data-remove-video]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = Number(e.target.dataset.removeVideo);
      appData.videos.splice(idx, 1);
      renderVideosEditor();
      markDirty();
    });
  });

  updateDashboardStats();
}

function collectFormIntoData() {
  Object.keys(DEFAULT_COLOURS).forEach((key) => {
    appData.colours[key] = document.getElementById(`hex-${key}`).value.trim() || DEFAULT_COLOURS[key];
  });

  appData.contacts = {
    phone: document.getElementById('contact-phone').value.trim(),
    whatsapp: document.getElementById('contact-whatsapp').value.trim(),
    instagram: document.getElementById('contact-instagram').value.trim(),
    instagramUrl: document.getElementById('contact-instagramUrl').value.trim(),
  };

  appData.site.brandName = document.getElementById('site-brandName').value.trim();
  appData.site.tagline = document.getElementById('site-tagline').value.trim();
  appData.site.ctaText = document.getElementById('site-ctaText').value.trim();
  appData.site.aboutTitle = document.getElementById('site-aboutTitle').value.trim();
  appData.site.heroSubtitle = document.getElementById('site-heroSubtitle').value.trim();
  appData.site.aboutText = document.getElementById('site-aboutText').value.trim();
  appData.site.bookingTitle = document.getElementById('site-bookingTitle').value.trim();
}

function buildPreviewCopy() {
  collectFormIntoData();
  const copy = structuredClone(appData);
  copy.projects = (copy.projects || []).map((proj) => {
    const pending = pendingUploads.get(proj.src);
    return pending ? { ...proj, src: pending.previewUrl } : proj;
  });
  copy.videos = (copy.videos || []).map((vid) => {
    const pendingSrc = pendingUploads.get(vid.src);
    const pendingPoster = pendingUploads.get(vid.poster);
    return {
      ...vid,
      src: pendingSrc ? pendingSrc.previewUrl : vid.src,
      poster: pendingPoster ? pendingPoster.previewUrl : vid.poster,
    };
  });
  return copy;
}

function previewChanges() {
  const previewCopy = buildPreviewCopy();
  try {
    sessionStorage.setItem(PREVIEW_DATA_KEY, JSON.stringify(previewCopy));
    window.open('index.html?preview=1', '_blank', 'noopener');
  } catch (err) {
    showStatus(`Could not open preview: ${err.message}`, 'error');
  }
}

function sanitizeFilename(name, fallbackExt = '.jpg') {
  const clean = name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : fallbackExt;
  return `${base}-${Date.now().toString(36)}${ext}`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      resolve({ base64, previewUrl: result });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function handleMultiplePhotosSelected(files) {
  if (!files || !files.length) return;
  let added = 0;
  for (const file of files) {
    if (!ALLOWED_IMAGE_EXT.test(file.name) || file.size > MAX_FILE_BYTES) {
      showStatus(`Skipped "${file.name}" — only images under 3 MB are allowed.`, 'error');
      continue;
    }
    const { base64, previewUrl } = await fileToBase64(file);
    const path = `assets/projects/${sanitizeFilename(file.name, '.jpg')}`;
    pendingUploads.set(path, { base64, previewUrl });
    appData.projects.push({
      src: path,
      alt: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      caption: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
    });
    added += 1;
  }
  if (added > 0) {
    renderPhotosEditor();
    markDirty();
    showStatus(`Added ${added} photo(s). Click "Save Changes" to publish.`);
  }
}

async function loadBaseJsonForDemo() {
  const res = await fetch(`data.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Unable to load local data.json');
  return res.json();
}

async function loadLatestData() {
  if (isDemoMode) {
    try {
      showStatus('Loading demo data...');
      const stored = localStorage.getItem(DEMO_DATA_KEY);
      const data = stored ? JSON.parse(stored) : await loadBaseJsonForDemo();
      pendingUploads.clear();
      selectedPhotoIndices.clear();
      clearDirty();
      populateForm(data);
      showEditorView();
      showStatus('DEMO MODE active — changes stay only in your browser.');
    } catch (err) {
      showStatus(err.message, 'error');
    }
    return;
  }

  try {
    showStatus('Loading latest site data...');
    const result = await callAdminApi({ action: 'load' });
    pendingUploads.clear();
    selectedPhotoIndices.clear();
    clearDirty();
    populateForm(result.data);
    showEditorView();
    showStatus('Loaded latest site data.');
  } catch (err) {
    if (err.status === 401) {
      await logout(true);
    }
    showStatus(err.message, 'error');
  }
}

async function saveChanges() {
  collectFormIntoData();
  appData.meta = { lastUpdated: new Date().toISOString() };

  if (isDemoMode) {
    try {
      setSavingState(true);
      const demoCopy = buildPreviewCopy();
      localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(demoCopy));
      pendingUploads.clear();
      clearDirty();
      populateForm(demoCopy);
      showStatus('Saved in DEMO MODE! Tap "Preview Site" to see your changes.');
    } catch (err) {
      showStatus(`Demo save failed: ${err.message}`, 'error');
    } finally {
      setSavingState(false);
    }
    return;
  }

  const activePaths = new Set([
    ...appData.projects.map((p) => p.src),
    ...appData.videos.map((v) => v.src),
    ...appData.videos.map((v) => v.poster),
  ]);
  const uploads = [];
  for (const [path, fileObj] of pendingUploads.entries()) {
    if (!activePaths.has(path)) continue;
    uploads.push({ path, base64: fileObj.base64 });
  }

  try {
    setSavingState(true);
    showStatus('Publishing changes to your live website...');
    const result = await callAdminApi({
      action: 'save',
      data: appData,
      uploads,
    });
    if (!result || !result.ok) {
      throw new Error('Save did not confirm completion.');
    }
    for (const [path, fileObj] of pendingUploads.entries()) {
      if (activePaths.has(path)) {
        savedPreviewCache.set(path, fileObj.previewUrl);
      }
    }
    pendingUploads.clear();
    clearDirty();
    renderPhotosEditor();
    renderVideosEditor();
    updateDashboardStats();
    showStatus('Saved and published! Changes are now live on the website.');
  } catch (err) {
    if (err.status === 401) {
      await logout(true);
    }
    showStatus(`Save failed: ${err.message}`, 'error');
  } finally {
    setSavingState(false);
  }
}

async function resetDemo() {
  if (!isDemoMode) return;
  if (!window.confirm('Reset all demo changes back to the original site data?')) return;
  localStorage.removeItem(DEMO_DATA_KEY);
  pendingUploads.clear();
  selectedPhotoIndices.clear();
  clearDirty();
  await loadLatestData();
  showStatus('Demo reset to the original site data.');
}

async function logout(skipConfirm = false) {
  if (!skipConfirm && hasUnsavedChanges && !window.confirm('You have unsaved changes. Log out anyway?')) {
    return;
  }
  if (!isDemoMode) {
    await callAdminApi({ action: 'logout' }).catch(() => {});
  }
  isDemoMode = false;
  clearDirty();
  sessionStorage.removeItem(DEMO_SESSION_KEY);
  const pwInput = document.getElementById('admin-password');
  if (pwInput) pwInput.value = '';
  showLoginView();
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

document.addEventListener('DOMContentLoaded', async () => {
  const localAllowed = isLocalOrPreviewHost();
  document.getElementById('demo-login-box').hidden = !localAllowed;

  window.addEventListener('beforeunload', (e) => {
    if (hasUnsavedChanges) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  const loginForm = document.getElementById('login-form');
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwInput = document.getElementById('admin-password');
    const submitted = pwInput.value;
    if (!submitted) return;

    try {
      showStatus('Checking password...');
      await callAdminApi({ action: 'login', password: submitted });
      isDemoMode = false;
      pwInput.value = '';
      sessionStorage.removeItem(DEMO_SESSION_KEY);
      await loadLatestData();
    } catch (err) {
      showStatus(err.message, 'error');
    }
  });

  document.getElementById('demo-login-btn').addEventListener('click', async () => {
    if (!localAllowed) return;
    isDemoMode = true;
    sessionStorage.setItem(DEMO_SESSION_KEY, '1');
    await loadLatestData();
  });

  document.getElementById('reset-demo-btn').addEventListener('click', resetDemo);

  document.getElementById('logout-btn').addEventListener('click', async () => {
    await logout();
    hideStatus();
  });

  document.getElementById('reload-data-btn').addEventListener('click', () => {
    if (hasUnsavedChanges && !window.confirm('Discard unsaved changes and reload latest data?')) return;
    loadLatestData();
  });

  ['save-top-btn', 'save-bottom-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', saveChanges);
  });

  ['preview-top-btn', 'preview-dash-btn', 'preview-bottom-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', previewChanges);
  });

  [
    'contact-phone',
    'contact-whatsapp',
    'contact-instagram',
    'contact-instagramUrl',
    'site-brandName',
    'site-tagline',
    'site-ctaText',
    'site-aboutTitle',
    'site-heroSubtitle',
    'site-aboutText',
    'site-bookingTitle',
  ].forEach((id) => {
    document.getElementById(id).addEventListener('input', markDirty);
  });

  Object.keys(DEFAULT_COLOURS).forEach((key) => {
    const colInput = document.getElementById(`col-${key}`);
    const hexInput = document.getElementById(`hex-${key}`);
    colInput.addEventListener('input', () => {
      hexInput.value = colInput.value;
      if (appData) {
        appData.colours[key] = colInput.value;
        applyAdminColours(appData.colours);
        markDirty();
      }
    });
    hexInput.addEventListener('input', () => {
      if (/^#[0-9a-fA-F]{6}$/.test(hexInput.value.trim()) && appData) {
        colInput.value = hexInput.value.trim();
        appData.colours[key] = hexInput.value.trim();
        applyAdminColours(appData.colours);
        markDirty();
      }
    });
  });

  document.getElementById('reset-colours-btn').addEventListener('click', () => {
    if (!appData) return;
    if (!window.confirm('Reset website colours to the default lavender & white palette?')) return;
    appData.colours = { ...DEFAULT_COLOURS };
    populateForm(appData);
    markDirty();
    showStatus('Reset colours to default lavender & white.');
  });

  document.getElementById('photo-upload-input').addEventListener('change', async (e) => {
    await handleMultiplePhotosSelected(e.target.files);
    e.target.value = '';
  });

  document.getElementById('select-all-photos').addEventListener('click', () => {
    if (!appData) return;
    appData.projects.forEach((_, idx) => selectedPhotoIndices.add(idx));
    renderPhotosEditor();
  });

  document.getElementById('clear-photo-selection').addEventListener('click', () => {
    selectedPhotoIndices.clear();
    renderPhotosEditor();
  });

  document.getElementById('remove-selected-photos').addEventListener('click', () => {
    if (!appData || !selectedPhotoIndices.size) {
      showStatus('Select one or more photos to remove.', 'error');
      return;
    }
    const count = selectedPhotoIndices.size;
    if (!window.confirm(`Remove ${count} selected photo(s)?`)) return;
    appData.projects = appData.projects.filter((_, idx) => !selectedPhotoIndices.has(idx));
    selectedPhotoIndices.clear();
    renderPhotosEditor();
    markDirty();
    showStatus(`Removed ${count} photo(s). Click "Save Changes" to publish.`);
  });

  document.getElementById('add-service-btn').addEventListener('click', () => {
    if (!appData) return;
    appData.services.push({
      id: `service-${Date.now().toString(36)}`,
      title: 'New Service',
      description: 'Describe this service.',
      tag: 'Bespoke',
    });
    renderServicesEditor();
    markDirty();
  });

  document.getElementById('add-step-btn').addEventListener('click', () => {
    if (!appData) return;
    const nextNum = String(appData.site.bookingSteps.length + 1).padStart(2, '0');
    appData.site.bookingSteps.push({
      step: nextNum,
      title: 'New Step',
      description: 'Describe this booking step.',
    });
    renderBookingEditor();
    markDirty();
  });

  document.getElementById('add-video-btn').addEventListener('click', () => {
    if (!appData) return;
    appData.videos.push({
      title: 'New Celebration Reel',
      src: '',
      poster: '',
      note: '',
    });
    renderVideosEditor();
    markDirty();
  });

  const savedDemo = localAllowed && sessionStorage.getItem(DEMO_SESSION_KEY) === '1';
  if (savedDemo) {
    isDemoMode = true;
    await loadLatestData();
    return;
  }

  showLoginView();
  try {
    const session = await callAdminApi(null, 'GET');
    if (session.authenticated) {
      await loadLatestData();
    }
  } catch (err) {
    if (!localAllowed) {
      showStatus(err.message, 'error');
    }
  }
});
