// IANA timezone midnight countdown and unlock state machine (zero dependencies).

export const TIMEZONES = Object.freeze([
  { id: 'America/New_York', label: 'New York (EST/EDT)' },
  { id: 'America/Chicago', label: 'Chicago (CST/CDT)' },
  { id: 'America/Denver', label: 'Denver (MST/MDT)' },
  { id: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)' },
  { id: 'Europe/London', label: 'London (GMT/BST)' },
  { id: 'Europe/Paris', label: 'Paris (CET/CEST)' },
  { id: 'Europe/Berlin', label: 'Berlin (CET/CEST)' },
  { id: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { id: 'Asia/Shanghai', label: 'Shanghai (CST)' },
  { id: 'Australia/Sydney', label: 'Sydney (AEDT/AEST)' },
  { id: 'Pacific/Auckland', label: 'Auckland (NZDT/NZST)' },
  { id: 'UTC', label: 'UTC (Universal)' }
]);

export function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
    return true;
  } catch {
    return false;
  }
}

export function detectLocalTimeZone() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(tz)) return tz;
  } catch {
    // ignore
  }
  return 'America/New_York';
}

function getZoneParts(utcMs, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const parts = {};
  for (const p of fmt.formatToParts(new Date(utcMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  // Normalize rare 24:00 formatting to 00
  if (parts.hour === 24) parts.hour = 0;
  return parts;
}

/**
 * Convert a wall-clock date/time in an IANA timezone to exact UTC epoch ms.
 * Uses two-pass offset convergence for DST accuracy without external libraries.
 */
export function zonedDateTimeToUtcMs({ year, month, day, hour = 0, minute = 0, second = 0, timeZone = 'UTC' }) {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = targetAsUtc;
  for (let i = 0; i < 3; i += 1) {
    const z = getZoneParts(guess, tz);
    const observedAsUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
    const diff = targetAsUtc - observedAsUtc;
    guess += diff;
    if (diff === 0) break;
  }
  return guess;
}

export function parseLocalDateTimeInput(dateStr, timeStr, timeZone) {
  const mDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!mDate) return null;
  const mTime = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(timeStr || '00:00').trim());
  const hour = mTime ? Number(mTime[1]) : 0;
  const minute = mTime ? Number(mTime[2]) : 0;
  const second = mTime && mTime[3] ? Number(mTime[3]) : 0;
  return zonedDateTimeToUtcMs({
    year: Number(mDate[1]),
    month: Number(mDate[2]),
    day: Number(mDate[3]),
    hour,
    minute,
    second,
    timeZone
  });
}

export function getPresetLockConfig(presetId, timeZone, nowMs = Date.now()) {
  const tz = isValidTimeZone(timeZone) ? timeZone : 'America/New_York';
  if (presetId === 'unlock-now') {
    return { enabled: false, dateStr: '', timeStr: '00:00', timeZone: tz, unlockAtMs: null };
  }
  if (presetId === 'new-year-2027') {
    return {
      enabled: true,
      dateStr: '2027-01-01',
      timeStr: '00:00',
      timeZone: tz,
      unlockAtMs: zonedDateTimeToUtcMs({ year: 2027, month: 1, day: 1, hour: 0, minute: 0, timeZone: tz })
    };
  }
  if (presetId === 'valentine-2027') {
    return {
      enabled: true,
      dateStr: '2027-02-14',
      timeStr: '00:00',
      timeZone: tz,
      unlockAtMs: zonedDateTimeToUtcMs({ year: 2027, month: 2, day: 14, hour: 0, minute: 0, timeZone: tz })
    };
  }
  // birthday-midnight: 7 days from now at 00:00 in recipient timezone
  const future = new Date(nowMs + 7 * 86400_000);
  const parts = getZoneParts(future.getTime(), tz);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
  return {
    enabled: true,
    dateStr,
    timeStr: '00:00',
    timeZone: tz,
    unlockAtMs: zonedDateTimeToUtcMs({
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: 0,
      minute: 0,
      timeZone: tz
    })
  };
}

export function evaluateLockState({ unlockAtMs, nowMs = Date.now(), previewUnlocked = false }) {
  if (!Number.isFinite(unlockAtMs) || unlockAtMs <= nowMs) {
    return {
      isLocked: false,
      isNaturallyLocked: false,
      isPreviewOverride: false,
      remainingMs: 0,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
      formatted: '00d 00h 00m 00s'
    };
  }
  const remainingMs = Math.max(0, Math.floor(unlockAtMs - nowMs));
  const totalSec = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return {
    isLocked: !previewUnlocked,
    isNaturallyLocked: true,
    isPreviewOverride: Boolean(previewUnlocked),
    remainingMs,
    parts: { days, hours, minutes, seconds },
    formatted: `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
  };
}

export function formatUnlockMoment(unlockAtMs, timeZone = 'UTC') {
  if (!Number.isFinite(unlockAtMs)) return 'Ready to open anytime';
  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(new Date(unlockAtMs));
    return formatted;
  } catch {
    return new Date(unlockAtMs).toISOString();
  }
}

/**
 * Pure countdown tick controller:
 * - Updates countdown digits in-place only while actively time-locked.
 * - Fires onUnlockTransition exactly once on the locked -> unlocked boundary.
 * - Never redraws or rebuilds DOM once unlocked or when initially expired.
 */
export function createCountdownTicker({ getConfig, onUpdateParts, onUnlockTransition }) {
  let wasLocked = false;

  function sync(lockState) {
    wasLocked = Boolean(lockState && lockState.isLocked);
  }

  function tick(nowMs = Date.now()) {
    const cfg = getConfig ? getConfig() : {};
    const hasTimer = Boolean(cfg.lockEnabled && Number.isFinite(cfg.unlockAtMs));
    const lockState = hasTimer
      ? evaluateLockState({
          unlockAtMs: cfg.unlockAtMs,
          nowMs,
          previewUnlocked: Boolean(cfg.previewUnlocked)
        })
      : evaluateLockState({ unlockAtMs: null, nowMs, previewUnlocked: false });

    if (lockState.isLocked) {
      wasLocked = true;
      if (onUpdateParts) onUpdateParts(lockState.parts, lockState);
      return { action: 'update', lockState };
    }

    if (wasLocked) {
      wasLocked = false;
      if (onUnlockTransition) onUnlockTransition(lockState);
      return { action: 'unlock', lockState };
    }

    return { action: 'idle', lockState };
  }

  return {
    sync,
    tick,
    isTrackingLock: () => wasLocked
  };
}
