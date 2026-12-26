// VelvetSeal Studio & Recipient main controller (zero dependencies, 100% local preview).

import { THEMES, THEME_IDS, TEMPLATES, getTemplate } from './themes.mjs';
import {
  TIMEZONES,
  detectLocalTimeZone,
  parseLocalDateTimeInput,
  getPresetLockConfig,
  evaluateLockState,
  createCountdownTicker
} from './time-lock.mjs';
import { encodeKeepsakeFragment, decodeKeepsakeFragment, hashPasscode } from './share-codec.mjs';
import {
  MAX_PHOTOS,
  validatePhotoBudget,
  formatBytes,
  compressFileToPolaroid,
  createSamplePolaroids
} from './photo-polaroid.mjs';
import { AMBIENT_TRACKS, createAmbientEngine } from './ambient-audio.mjs';
import { buildPostcardPdf } from './postcard-pdf.mjs';
import { renderStage, updateCountdownDom } from './ui-stage.mjs';

const ambient = createAmbientEngine();

const state = {
  recipientMode: false,
  theme: 'midnight-gold',
  ambient: 'music-box',
  recipient: 'Elena',
  sender: 'Marcus',
  title: 'Open at Midnight — Here Is to 2027',
  body: TEMPLATES['new-year'].body,
  lockEnabled: true,
  dateStr: '2027-01-01',
  timeStr: '00:00',
  timeZone: detectLocalTimeZone(),
  unlockAtMs: null,
  previewUnlocked: false,
  passcode: '',
  passcodeHint: '',
  passcodeHash: '',
  passcodeVerified: false,
  passcodeError: '',
  photos: [],
  unsealed: false,
  cracking: false,
  lastShareUrl: ''
};

const dom = {};

function $(id) {
  return document.getElementById(id);
}

function showToast(msg, isError = false, durationMs = 3200) {
  if (!dom.toast) return;
  dom.toast.textContent = msg;
  dom.toast.classList.toggle('is-error', isError);
  dom.toast.classList.add('is-visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => dom.toast.classList.remove('is-visible'), durationMs);
}

function invalidateShareLink() {
  state.lastShareUrl = '';
  if (dom.shareLinkOutput && dom.shareLinkOutput.value) {
    dom.shareLinkOutput.value = '';
  }
  if (dom.shareLinkStats) {
    dom.shareLinkStats.textContent = 'Letter updated — click Create Free Wax-Seal Link or Download PDF to refresh your #v1 URL.';
  }
}

function syncUnlockMs() {
  if (!state.lockEnabled || !state.dateStr) {
    state.unlockAtMs = null;
  } else {
    state.unlockAtMs = parseLocalDateTimeInput(state.dateStr, state.timeStr, state.timeZone);
  }
}

function renderPhotoTray() {
  if (!dom.photoList || !dom.photoBudget) return;
  const budget = validatePhotoBudget(state.photos);
  dom.photoBudget.textContent = `${budget.count}/${MAX_PHOTOS} photos · ${formatBytes(budget.totalBytes)} / 2.50 MB (Browser RAM only — 0 bytes uploaded)`;
  dom.photoList.replaceChildren();
  state.photos.forEach((p, idx) => {
    const item = document.createElement('div');
    item.className = 'photo-thumb-card';
    const img = document.createElement('img');
    img.src = p.objectUrl;
    img.alt = p.caption || `Photo ${idx + 1}`;
    item.appendChild(img);

    const meta = document.createElement('div');
    meta.className = 'photo-thumb-meta';
    const cap = document.createElement('input');
    cap.type = 'text';
    cap.className = 'thumb-caption-input';
    cap.value = p.caption;
    cap.maxLength = 48;
    cap.setAttribute('aria-label', `Caption for photo ${idx + 1}`);
    cap.addEventListener('input', () => {
      p.caption = cap.value;
      renderAll();
    });
    const info = document.createElement('span');
    info.className = 'thumb-size';
    info.textContent = `${formatBytes(p.bytes)} · ${p.width}×${p.height}`;
    meta.appendChild(cap);
    meta.appendChild(info);
    item.appendChild(meta);

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'thumb-remove-btn';
    rm.textContent = 'Remove';
    rm.addEventListener('click', () => {
      URL.revokeObjectURL(p.objectUrl);
      state.photos.splice(idx, 1);
      renderPhotoTray();
      renderAll();
    });
    item.appendChild(rm);
    dom.photoList.appendChild(item);
  });
}

function renderThemeButtons() {
  if (!dom.themePicker) return;
  dom.themePicker.replaceChildren();
  for (const id of THEME_IDS) {
    const t = THEMES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-chip${state.theme === id ? ' is-active' : ''}`;
    btn.dataset.themeId = id;
    const dot = document.createElement('span');
    dot.className = `theme-swatch swatch-${id}`;
    btn.appendChild(dot);
    btn.appendChild(document.createTextNode(t.shortName));
    btn.addEventListener('click', () => {
      state.theme = id;
      invalidateShareLink();
      renderThemeButtons();
      renderAll();
    });
    dom.themePicker.appendChild(btn);
  }
}

function syncFormFromState() {
  if (dom.recipientInput) dom.recipientInput.value = state.recipient;
  if (dom.senderInput) dom.senderInput.value = state.sender;
  if (dom.titleInput) dom.titleInput.value = state.title;
  if (dom.bodyInput) dom.bodyInput.value = state.body;
  if (dom.lockToggle) dom.lockToggle.checked = state.lockEnabled;
  if (dom.dateInput) dom.dateInput.value = state.dateStr;
  if (dom.timeInput) dom.timeInput.value = state.timeStr;
  if (dom.tzSelect) {
    if (![...dom.tzSelect.options].some((o) => o.value === state.timeZone)) {
      const opt = document.createElement('option');
      opt.value = state.timeZone;
      opt.textContent = state.timeZone;
      dom.tzSelect.appendChild(opt);
    }
    dom.tzSelect.value = state.timeZone;
  }
  if (dom.ambientSelect) dom.ambientSelect.value = state.ambient;
  if (dom.previewUnlockToggle) dom.previewUnlockToggle.checked = state.previewUnlocked;
  if (dom.passcodeInput) dom.passcodeInput.value = state.passcode;
  if (dom.passcodeHintInput) dom.passcodeHintInput.value = state.passcodeHint;
  renderThemeButtons();
}

let countdownTimerId = null;

function stopCountdownInterval() {
  if (countdownTimerId !== null) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }
}

const countdownTicker = createCountdownTicker({
  getConfig: () => ({
    lockEnabled: state.lockEnabled,
    unlockAtMs: state.unlockAtMs,
    previewUnlocked: !state.recipientMode && state.previewUnlocked
  }),
  onUpdateParts: (parts) => {
    updateCountdownDom(dom.stageHost, parts);
  },
  onUnlockTransition: () => {
    stopCountdownInterval();
    renderAll();
  }
});

function syncCountdownInterval(lockState) {
  countdownTicker.sync(lockState);
  if (state.lockEnabled && state.unlockAtMs && lockState.isLocked) {
    if (countdownTimerId === null) {
      countdownTimerId = setInterval(() => {
        countdownTicker.tick(Date.now());
      }, 1000);
    }
  } else {
    stopCountdownInterval();
  }
}

function renderAll() {
  const lockState = evaluateLockState({
    unlockAtMs: state.unlockAtMs,
    nowMs: Date.now(),
    previewUnlocked: !state.recipientMode && state.previewUnlocked
  });
  document.body.classList.toggle('is-recipient-view', state.recipientMode);
  if (dom.composerPanel) dom.composerPanel.hidden = state.recipientMode;
  if (dom.recipientBanner) dom.recipientBanner.hidden = !state.recipientMode;
  if (dom.lockFields) dom.lockFields.hidden = !state.lockEnabled;
  renderStage(dom.stageHost, state, lockState, {
    onBreakSeal: () => {
      if (state.cracking) return;
      state.cracking = true;
      ambient.playWaxBreakSound();
      renderAll();
      setTimeout(() => {
        state.cracking = false;
        state.unsealed = true;
        if (state.ambient !== 'off' && !ambient.isMuted()) ambient.start(state.ambient);
        renderAll();
      }, 420);
    },
    onReseal: () => {
      state.unsealed = false;
      ambient.stop();
      renderAll();
    },
    onTogglePreviewUnlock: () => {
      state.previewUnlocked = !state.previewUnlocked;
      if (dom.previewUnlockToggle) dom.previewUnlockToggle.checked = state.previewUnlocked;
      renderAll();
    },
    onVerifyPasscode: async (entered) => {
      const h = await hashPasscode(entered);
      if (h && h === state.passcodeHash) {
        state.passcodeVerified = true;
        state.passcodeError = '';
        renderAll();
      } else {
        state.passcodeError = 'Passcode did not match. Please try again.';
        renderAll();
      }
    },
    onSendSurpriseBack: () => {
      state.recipientMode = false;
      state.unsealed = false;
      state.passcodeHash = '';
      state.passcodeVerified = false;
      invalidateShareLink();
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Studio ready — craft your own wax-sealed reply.');
    }
  });
  syncCountdownInterval(lockState);
}

async function generateFreeShareLink() {
  syncUnlockMs();
  const res = await encodeKeepsakeFragment({
    theme: state.theme,
    ambient: state.ambient,
    recipient: state.recipient,
    sender: state.sender,
    title: state.title,
    body: state.body,
    unlockAtMs: state.lockEnabled ? state.unlockAtMs : null,
    timeZone: state.timeZone,
    passcode: state.passcode,
    passcodeHint: state.passcodeHint
  });
  const baseUrl = window.location.origin === 'null'
    ? 'https://seal.deepfundai.com/'
    : `${window.location.origin}${window.location.pathname}`;
  const fullUrl = `${baseUrl}${res.fragment}`;
  state.lastShareUrl = fullUrl;
  if (dom.shareLinkOutput) dom.shareLinkOutput.value = fullUrl;
  if (dom.shareLinkStats) {
    const photoNote = state.photos.length > 0
      ? ' · Note: Free text link carries your letter & seal; Polaroid hosting unlocks in Forever Keepsake ($9.90).'
      : '';
    dom.shareLinkStats.textContent = `Zero-server #v1 link ready (${res.fragment.length} chars, mode: ${res.mode === 'z' ? 'deflate-raw' : 'raw'})${photoNote}`;
  }
  return fullUrl;
}

async function downloadQrPdf(cardSize) {
  try {
    const url = await generateFreeShareLink();
    const result = buildPostcardPdf({
      size: cardSize,
      themeId: state.theme,
      recipient: state.recipient,
      sender: state.sender,
      title: state.title,
      unlockAtMs: state.lockEnabled ? state.unlockAtMs : null,
      timeZone: state.timeZone,
      shareUrl: url,
      previewWatermark: true
    });
    const blob = new Blob([result.bytes], { type: 'application/pdf' });
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (state.recipient || 'keepsake').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'keepsake';
    a.href = dlUrl;
    a.download = `velvetseal-${safeName}-${cardSize}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(dlUrl), 60000);
    if (result.qrFallbackToHome) {
      showToast(
        `Downloaded ${cardSize.toUpperCase()} PDF, but your #v1 link (${url.length} chars) exceeded the 820-char QR cap — QR points to seal.deepfundai.com. Shorten your letter to embed the direct link.`,
        true,
        5500
      );
    } else {
      showToast(`Downloaded printable ${cardSize.toUpperCase()} QR card PDF (QR v${result.qrVersion}).`);
    }
  } catch (err) {
    showToast(err?.message || 'Could not generate PDF.', true);
  }
}

function applyTemplate(tplId) {
  const tpl = getTemplate(tplId);
  state.theme = tpl.theme;
  state.ambient = tpl.ambient;
  state.recipient = tpl.recipient;
  state.sender = tpl.sender;
  state.title = tpl.title;
  state.body = tpl.body;
  const lockCfg = getPresetLockConfig(tpl.presetLock, state.timeZone);
  state.lockEnabled = lockCfg.enabled;
  state.dateStr = lockCfg.dateStr;
  state.timeStr = lockCfg.timeStr;
  state.unlockAtMs = lockCfg.unlockAtMs;
  state.unsealed = false;
  invalidateShareLink();
  syncFormFromState();
  renderAll();
}

function renderPricingModal() {
  const cfg = window.VELVETSEAL_CHECKOUT_CONFIG;
  if (!cfg || !dom.pricingBody) return;
  dom.pricingBody.replaceChildren();

  const note = document.createElement('p');
  note.className = 'modal-anchor-note';
  note.textContent = cfg.plannedPricing.competitorAnchorNote;
  dom.pricingBody.appendChild(note);

  const grid = document.createElement('div');
  grid.className = 'pricing-grid';
  const plans = [
    {
      name: 'Free Forever',
      price: '$0',
      sub: 'No account required',
      items: [
        'Unlimited local wax-seal & Polaroid preview (0 upload)',
        'Free zero-server text wax-seal share link (#v1)',
        'Printable A5 & 4x6 QR keepsake card preview PDF'
      ],
      cta: 'Active Now in Free Preview',
      disabled: false,
      action: () => dom.pricingModal.close()
    },
    {
      name: cfg.plannedPricing.foreverKeepsake.name,
      price: `$${cfg.plannedPricing.foreverKeepsake.priceUsd.toFixed(2)}`,
      sub: 'One-time payment · Never expires',
      items: cfg.plannedPricing.foreverKeepsake.includes,
      cta: cfg.checkoutEnabled ? 'Unlock Forever Keepsake' : 'Checkout Opens Soon (Free Preview Active)',
      disabled: !cfg.checkoutEnabled,
      highlight: true
    },
    {
      name: cfg.plannedPricing.yearPass.name,
      price: `$${cfg.plannedPricing.yearPass.priceUsd.toFixed(2)}`,
      sub: 'One-time pack · 5 full keepsakes',
      items: cfg.plannedPricing.yearPass.includes,
      cta: cfg.checkoutEnabled ? 'Get Year Pass' : 'Checkout Opens Soon (Free Preview Active)',
      disabled: !cfg.checkoutEnabled
    }
  ];

  for (const plan of plans) {
    const card = document.createElement('article');
    card.className = `price-card${plan.highlight ? ' is-featured' : ''}`;
    const h = document.createElement('h3');
    h.textContent = plan.name;
    const p = document.createElement('div');
    p.className = 'price-figure';
    p.textContent = plan.price;
    const sub = document.createElement('p');
    sub.className = 'price-sub';
    sub.textContent = plan.sub;
    const ul = document.createElement('ul');
    ul.className = 'price-list';
    for (const item of plan.items) {
      const li = document.createElement('li');
      li.textContent = item;
      ul.appendChild(li);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = plan.highlight ? 'btn-primary' : 'btn-soft';
    btn.textContent = plan.cta;
    btn.disabled = plan.disabled;
    if (plan.action) btn.addEventListener('click', plan.action);
    card.append(h, p, sub, ul, btn);
    grid.appendChild(card);
  }
  dom.pricingBody.appendChild(grid);
}

async function hydrateFromLocation() {
  if (window.location.hash && window.location.hash.startsWith('#v1=')) {
    const decoded = await decodeKeepsakeFragment(window.location.hash);
    if (decoded.ok) {
      Object.assign(state, {
        recipientMode: true,
        theme: decoded.data.theme,
        ambient: decoded.data.ambient,
        recipient: decoded.data.recipient,
        sender: decoded.data.sender,
        title: decoded.data.title,
        body: decoded.data.body,
        lockEnabled: Boolean(decoded.data.unlockAtMs),
        unlockAtMs: decoded.data.unlockAtMs,
        timeZone: decoded.data.timeZone || 'UTC',
        passcodeHash: decoded.data.passcodeHash,
        passcodeHint: decoded.data.passcodeHint,
        passcodeVerified: !decoded.data.passcodeHash,
        passcodeError: '',
        unsealed: false
      });
      renderAll();
      return;
    }
    showToast(decoded.error || 'Could not decode keepsake link.', true);
  }
  const params = new URLSearchParams(window.location.search);
  const tpl = params.get('template');
  applyTemplate(tpl && TEMPLATES[tpl] ? tpl : 'new-year');
}

function bindEvents() {
  for (const tz of TIMEZONES) {
    const opt = document.createElement('option');
    opt.value = tz.id;
    opt.textContent = tz.label;
    dom.tzSelect.appendChild(opt);
  }
  for (const track of AMBIENT_TRACKS) {
    const opt = document.createElement('option');
    opt.value = track.id;
    opt.textContent = track.label;
    dom.ambientSelect.appendChild(opt);
  }

  dom.recipientInput.addEventListener('input', () => { state.recipient = dom.recipientInput.value; invalidateShareLink(); renderAll(); });
  dom.senderInput.addEventListener('input', () => { state.sender = dom.senderInput.value; invalidateShareLink(); renderAll(); });
  dom.titleInput.addEventListener('input', () => { state.title = dom.titleInput.value; invalidateShareLink(); renderAll(); });
  dom.bodyInput.addEventListener('input', () => { state.body = dom.bodyInput.value; invalidateShareLink(); renderAll(); });
  dom.passcodeInput.addEventListener('input', () => { state.passcode = dom.passcodeInput.value; invalidateShareLink(); });
  dom.passcodeHintInput.addEventListener('input', () => { state.passcodeHint = dom.passcodeHintInput.value; invalidateShareLink(); });

  dom.lockToggle.addEventListener('change', () => {
    state.lockEnabled = dom.lockToggle.checked;
    syncUnlockMs();
    invalidateShareLink();
    renderAll();
  });
  const onDateUpdate = () => { state.dateStr = dom.dateInput.value; syncUnlockMs(); invalidateShareLink(); renderAll(); };
  const onTimeUpdate = () => { state.timeStr = dom.timeInput.value; syncUnlockMs(); invalidateShareLink(); renderAll(); };
  dom.dateInput.addEventListener('change', onDateUpdate);
  dom.dateInput.addEventListener('input', onDateUpdate);
  dom.timeInput.addEventListener('change', onTimeUpdate);
  dom.timeInput.addEventListener('input', onTimeUpdate);
  dom.tzSelect.addEventListener('change', () => { state.timeZone = dom.tzSelect.value; syncUnlockMs(); invalidateShareLink(); renderAll(); });
  dom.previewUnlockToggle.addEventListener('change', () => { state.previewUnlocked = dom.previewUnlockToggle.checked; renderAll(); });

  document.querySelectorAll('[data-lock-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cfg = getPresetLockConfig(btn.dataset.lockPreset, state.timeZone);
      state.lockEnabled = cfg.enabled;
      state.dateStr = cfg.dateStr;
      state.timeStr = cfg.timeStr;
      state.unlockAtMs = cfg.unlockAtMs;
      state.unsealed = false;
      invalidateShareLink();
      syncFormFromState();
      renderAll();
    });
  });

  document.querySelectorAll('[data-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTemplate(btn.dataset.template);
      showToast(`Loaded "${getTemplate(btn.dataset.template).label}" stationery.`);
    });
  });

  dom.ambientSelect.addEventListener('change', () => {
    state.ambient = dom.ambientSelect.value;
    invalidateShareLink();
    if (state.unsealed && !ambient.isMuted()) ambient.start(state.ambient);
  });

  dom.muteBtn.addEventListener('click', () => {
    const next = !ambient.isMuted();
    ambient.setMuted(next);
    dom.muteBtn.textContent = next ? 'Sound: Muted' : 'Sound: On';
    dom.muteBtn.setAttribute('aria-pressed', String(next));
  });

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    for (const file of files) {
      if (state.photos.length >= MAX_PHOTOS) {
        showToast(`Maximum ${MAX_PHOTOS} Polaroid photos per keepsake.`, true);
        break;
      }
      try {
        const compressed = await compressFileToPolaroid(file);
        const testBudget = validatePhotoBudget([...state.photos, compressed]);
        if (!testBudget.ok) {
          URL.revokeObjectURL(compressed.objectUrl);
          showToast(testBudget.errors[0], true);
          break;
        }
        state.photos.push(compressed);
      } catch (err) {
        showToast(err?.message || 'Photo compression failed.', true);
      }
    }
    renderPhotoTray();
    renderAll();
  };

  dom.photoInput.addEventListener('change', () => {
    handleFiles(dom.photoInput.files);
    dom.photoInput.value = '';
  });
  dom.photoDropzone.addEventListener('dragover', (e) => { e.preventDefault(); dom.photoDropzone.classList.add('is-drag'); });
  dom.photoDropzone.addEventListener('dragleave', () => dom.photoDropzone.classList.remove('is-drag'));
  dom.photoDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dom.photoDropzone.classList.remove('is-drag');
    handleFiles(e.dataTransfer?.files);
  });

  dom.loadSamplePhotosBtn.addEventListener('click', async () => {
    state.photos.forEach((p) => URL.revokeObjectURL(p.objectUrl));
    state.photos = await createSamplePolaroids();
    renderPhotoTray();
    renderAll();
    showToast('Loaded 3 sample Polaroids in browser RAM (0 server upload).');
  });

  dom.generateLinkBtn.addEventListener('click', async () => {
    try {
      const url = await generateFreeShareLink();
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).catch(() => {});
      }
      showToast('Free wax-seal link created & copied.');
    } catch (err) {
      showToast(err?.message || 'Could not encode link.', true);
    }
  });

  dom.openRecipientViewBtn.addEventListener('click', async () => {
    try {
      await generateFreeShareLink();
      const idx = state.lastShareUrl.indexOf('#v1=');
      if (idx >= 0) {
        window.location.hash = state.lastShareUrl.slice(idx);
        await hydrateFromLocation();
      }
    } catch (err) {
      showToast(err?.message || 'Could not open recipient view.', true);
    }
  });

  dom.downloadA5Btn.addEventListener('click', () => downloadQrPdf('a5'));
  dom.download4x6Btn.addEventListener('click', () => downloadQrPdf('postcard-4x6'));

  dom.openPricingBtn.addEventListener('click', () => { renderPricingModal(); dom.pricingModal.showModal(); });
  dom.closePricingBtn.addEventListener('click', () => dom.pricingModal.close());
  dom.pricingModal.addEventListener('click', (e) => { if (e.target === dom.pricingModal) dom.pricingModal.close(); });
  window.addEventListener('hashchange', () => hydrateFromLocation());
}

function init() {
  Object.assign(dom, {
    composerPanel: $('composerPanel'),
    recipientBanner: $('recipientBanner'),
    stageHost: $('stageHost'),
    themePicker: $('themePicker'),
    recipientInput: $('recipientInput'),
    senderInput: $('senderInput'),
    titleInput: $('titleInput'),
    bodyInput: $('bodyInput'),
    lockToggle: $('lockToggle'),
    lockFields: $('lockFields'),
    dateInput: $('dateInput'),
    timeInput: $('timeInput'),
    tzSelect: $('tzSelect'),
    previewUnlockToggle: $('previewUnlockToggle'),
    passcodeInput: $('passcodeInput'),
    passcodeHintInput: $('passcodeHintInput'),
    ambientSelect: $('ambientSelect'),
    muteBtn: $('muteBtn'),
    photoDropzone: $('photoDropzone'),
    photoInput: $('photoInput'),
    photoList: $('photoList'),
    photoBudget: $('photoBudget'),
    loadSamplePhotosBtn: $('loadSamplePhotosBtn'),
    generateLinkBtn: $('generateLinkBtn'),
    openRecipientViewBtn: $('openRecipientViewBtn'),
    shareLinkOutput: $('shareLinkOutput'),
    shareLinkStats: $('shareLinkStats'),
    downloadA5Btn: $('downloadA5Btn'),
    download4x6Btn: $('download4x6Btn'),
    openPricingBtn: $('openPricingBtn'),
    pricingModal: $('pricingModal'),
    pricingBody: $('pricingBody'),
    closePricingBtn: $('closePricingBtn'),
    toast: $('toastBanner')
  });

  bindEvents();
  renderPhotoTray();
  hydrateFromLocation();
}

init();
