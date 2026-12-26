// Safe DOM renderer for VelvetSeal wax-seal envelope, letter unseal, Polaroid fan & countdown.

import { getTheme } from './themes.mjs';
import { formatUnlockMoment } from './time-lock.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

export function buildWaxSealSvg(theme, cracked = false) {
  const svg = svgEl('svg', { viewBox: '0 0 120 120', class: 'wax-svg', 'aria-hidden': 'true' });
  const defs = svgEl('defs');
  const grad = svgEl('radialGradient', { id: `wg-${theme.id}`, cx: '35%', cy: '30%', r: '70%' });
  grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': theme.waxHighlight }));
  grad.appendChild(svgEl('stop', { offset: '70%', 'stop-color': theme.waxColor }));
  grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#2b0b10' }));
  defs.appendChild(grad);
  svg.appendChild(defs);

  // Organic molten wax silhouette
  svg.appendChild(svgEl('path', {
    d: 'M60 7 C77 6 93 13 102 26 C113 40 115 59 109 76 C103 94 88 109 69 112 C49 115 29 108 17 93 C6 78 5 57 12 40 C19 22 39 8 60 7 Z',
    fill: `url(#wg-${theme.id})`,
    stroke: 'rgba(255,255,255,0.22)',
    'stroke-width': '1.5'
  }));
  svg.appendChild(svgEl('circle', {
    cx: '60', cy: '60', r: '39',
    fill: 'none',
    stroke: 'rgba(255,255,255,0.38)',
    'stroke-width': '2'
  }));
  svg.appendChild(svgEl('circle', {
    cx: '60', cy: '60', r: '33',
    fill: 'none',
    stroke: 'rgba(0,0,0,0.25)',
    'stroke-width': '1.2'
  }));

  const text = svgEl('text', {
    x: '60', y: '71',
    'text-anchor': 'middle',
    fill: 'rgba(255,248,236,0.94)',
    'font-size': '34',
    'font-family': 'Georgia, serif',
    'font-weight': '700'
  });
  text.textContent = theme.waxMonogram || 'V';
  svg.appendChild(text);

  if (cracked) {
    svg.appendChild(svgEl('path', {
      d: 'M24 28 L49 52 L44 66 L71 78 L95 96 M76 22 L62 49 L77 61',
      fill: 'none',
      stroke: 'rgba(255,248,236,0.88)',
      'stroke-width': '2.4',
      'stroke-linecap': 'round'
    }));
  }
  return svg;
}

export function renderStage(container, state, lockState, handlers) {
  const theme = getTheme(state.theme);
  container.dataset.theme = theme.id;
  container.replaceChildren();

  const stageCard = el('div', `velvet-stage theme-${theme.id}`);
  if (state.recipientMode) stageCard.classList.add('recipient-stage');

  // Stage top ribbon
  const metaRow = el('div', 'stage-meta-row');
  const badge = el('span', 'stage-pill', state.recipientMode ? 'Private Wax-Sealed Keepsake' : `Live Preview · ${theme.shortName}`);
  metaRow.appendChild(badge);
  if (lockState.isPreviewOverride) {
    metaRow.appendChild(el('span', 'stage-pill stage-pill-amber', 'Sender Preview Override (Unlocked View)'));
  } else if (lockState.isLocked) {
    metaRow.appendChild(el('span', 'stage-pill stage-pill-lock', 'Time-Locked'));
  } else if (state.unsealed) {
    metaRow.appendChild(el('span', 'stage-pill stage-pill-open', 'Seal Broken'));
  }
  stageCard.appendChild(metaRow);

  // If sealed OR locked OR passcode-gated, render the tactile envelope & wax seal
  const needsPasscode = Boolean(state.passcodeHash && !state.passcodeVerified);
  if (!state.unsealed || lockState.isLocked || needsPasscode) {
    const envWrap = el('div', 'envelope-wrap');
    if (state.cracking) envWrap.classList.add('is-cracking');

    const envelope = el('div', 'envelope-shell');
    envelope.appendChild(el('div', 'envelope-flap'));
    envelope.appendChild(el('div', 'envelope-pocket'));

    const address = el('div', 'envelope-address');
    address.appendChild(el('span', 'env-label', 'Sealed for'));
    address.appendChild(el('h2', 'env-recipient', state.recipient || 'Someone Special'));
    address.appendChild(el('p', 'env-title', state.title || 'A Sealed Keepsake Letter'));
    address.appendChild(el('span', 'env-from', `From ${state.sender || 'Someone Who Cares'}`));
    envelope.appendChild(address);

    const sealBtn = el('button', 'wax-seal-btn');
    sealBtn.type = 'button';
    sealBtn.id = 'waxSealBtn';
    sealBtn.setAttribute('aria-label', lockState.isLocked ? 'Time-locked wax seal' : 'Tap or press to break wax seal');
    sealBtn.appendChild(buildWaxSealSvg(theme, state.cracking));
    if (lockState.isLocked) {
      sealBtn.disabled = true;
      sealBtn.classList.add('is-locked');
    } else if (!needsPasscode) {
      sealBtn.addEventListener('click', handlers.onBreakSeal);
    }
    envelope.appendChild(sealBtn);
    envWrap.appendChild(envelope);

    // Below envelope: either countdown lock panel, passcode gate, or unseal callout
    if (lockState.isLocked) {
      const lockBox = el('div', 'countdown-panel');
      lockBox.appendChild(el('p', 'countdown-kicker', 'Sealed Until Recipient Midnight'));
      const clock = el('div', 'countdown-grid');
      const units = [
        ['days', 'Days', lockState.parts.days],
        ['hours', 'Hours', lockState.parts.hours],
        ['minutes', 'Mins', lockState.parts.minutes],
        ['seconds', 'Secs', lockState.parts.seconds]
      ];
      for (const [unitKey, label, num] of units) {
        const cell = el('div', 'countdown-cell');
        const numEl = el('strong', 'countdown-num', String(num).padStart(2, '0'));
        numEl.dataset.countdownUnit = unitKey;
        cell.appendChild(numEl);
        cell.appendChild(el('span', 'countdown-unit', label));
        clock.appendChild(cell);
      }
      lockBox.appendChild(clock);
      lockBox.appendChild(el('p', 'countdown-target', `Unlocks ${formatUnlockMoment(state.unlockAtMs, state.timeZone)} (${state.timeZone})`));
      if (!state.recipientMode) {
        const previewBtn = el('button', 'btn-soft', 'Preview Unlocked State');
        previewBtn.type = 'button';
        previewBtn.id = 'stagePreviewUnlockBtn';
        previewBtn.addEventListener('click', handlers.onTogglePreviewUnlock);
        lockBox.appendChild(previewBtn);
      }
      envWrap.appendChild(lockBox);
    } else if (needsPasscode) {
      const passBox = el('div', 'passcode-panel');
      passBox.appendChild(el('p', 'passcode-title', 'This wax seal is protected by a private passcode'));
      if (state.passcodeHint) {
        passBox.appendChild(el('p', 'passcode-hint', `Hint: ${state.passcodeHint}`));
      }
      const row = el('div', 'passcode-row');
      const inp = el('input', 'field-input');
      inp.type = 'password';
      inp.placeholder = 'Enter passcode to unseal...';
      inp.setAttribute('aria-label', 'Keepsake passcode');
      const unlockBtn = el('button', 'btn-primary', 'Unlock Seal');
      unlockBtn.type = 'button';
      unlockBtn.addEventListener('click', () => handlers.onVerifyPasscode(inp.value));
      row.appendChild(inp);
      row.appendChild(unlockBtn);
      passBox.appendChild(row);
      if (state.passcodeError) {
        passBox.appendChild(el('p', 'error-inline', state.passcodeError));
      }
      envWrap.appendChild(passBox);
    } else {
      const prompt = el('div', 'unseal-prompt');
      const btn = el('button', 'btn-primary', 'Break Wax Seal & Open Letter');
      btn.type = 'button';
      btn.id = 'breakSealCta';
      btn.addEventListener('click', handlers.onBreakSeal);
      prompt.appendChild(btn);
      prompt.appendChild(el('p', 'prompt-hint', 'Tap the wax seal to crack it open with gentle ambient sound.'));
      envWrap.appendChild(prompt);
    }

    stageCard.appendChild(envWrap);
  } else {
    // Unsealed stationery letter + Polaroid photo fan
    const letter = el('article', 'stationery-sheet is-revealed');
    const head = el('header', 'letter-header');
    head.appendChild(el('span', 'letter-kicker', 'Wax Seal Broken'));
    head.appendChild(el('h2', 'letter-title', state.title || 'A Sealed Keepsake Letter'));
    head.appendChild(el('p', 'letter-salutation', `Dearest ${state.recipient || 'Friend'},`));
    letter.appendChild(head);

    const bodyWrap = el('div', 'letter-body');
    const paragraphs = String(state.body || '').split(/\n{2,}/).filter((p) => p.trim());
    if (!paragraphs.length) {
      bodyWrap.appendChild(el('p', '', 'Write your letter in the studio panel to see it engraved on fine stationery.'));
    } else {
      for (const p of paragraphs) {
        const pNode = el('p', '');
        const lines = p.split('\n');
        lines.forEach((line, idx) => {
          if (idx > 0) pNode.appendChild(document.createElement('br'));
          pNode.appendChild(document.createTextNode(line));
        });
        bodyWrap.appendChild(pNode);
      }
    }
    letter.appendChild(bodyWrap);

    const sig = el('div', 'letter-signature');
    sig.appendChild(el('span', 'sig-closing', 'Yours always,'));
    sig.appendChild(el('strong', 'sig-name', state.sender || 'Someone Who Cares'));
    letter.appendChild(sig);

    // Local Polaroids (if attached in studio preview)
    if (state.photos.length > 0) {
      const galSection = el('section', 'polaroid-gallery');
      galSection.appendChild(el('h3', 'polaroid-heading', `Attached Polaroid Memories (${state.photos.length}/5 · Local Preview)`));
      const grid = el('div', 'polaroid-fan');
      state.photos.forEach((photo, idx) => {
        const fig = el('figure', `polaroid-card tilt-${idx % 4}`);
        const img = el('img', 'polaroid-img');
        img.src = photo.objectUrl;
        img.alt = photo.caption || `Polaroid memory ${idx + 1}`;
        fig.appendChild(img);
        fig.appendChild(el('figcaption', 'polaroid-cap', photo.caption || `Memory #${idx + 1}`));
        grid.appendChild(fig);
      });
      galSection.appendChild(grid);
      letter.appendChild(galSection);
    }

    const actions = el('div', 'letter-actions');
    const resealBtn = el('button', 'btn-soft', 'Re-Seal Envelope');
    resealBtn.type = 'button';
    resealBtn.id = 'resealBtn';
    resealBtn.addEventListener('click', handlers.onReseal);
    actions.appendChild(resealBtn);
    letter.appendChild(actions);

    stageCard.appendChild(letter);
  }

  // Viral recipient reply loop bar (always visible in recipient mode, subtle preview in studio)
  const viralBar = el('div', 'viral-footer-bar');
  viralBar.appendChild(el('span', 'viral-copy', 'Loved opening this wax-sealed keepsake?'));
  const replyBtn = el('button', 'btn-viral', 'Send a surprise back in 3 mins →');
  replyBtn.type = 'button';
  replyBtn.id = 'sendSurpriseBackBtn';
  replyBtn.addEventListener('click', handlers.onSendSurpriseBack);
  viralBar.appendChild(replyBtn);
  stageCard.appendChild(viralBar);

  container.appendChild(stageCard);
}

export function updateCountdownDom(container, parts) {
  if (!container || !parts) return false;
  const units = ['days', 'hours', 'minutes', 'seconds'];
  let updated = 0;
  for (const unit of units) {
    const node = container.querySelector(`.countdown-num[data-countdown-unit="${unit}"]`);
    if (node) {
      const nextText = String(parts[unit] ?? 0).padStart(2, '0');
      if (node.textContent !== nextText) node.textContent = nextText;
      updated += 1;
    }
  }
  return updated === 4;
}
