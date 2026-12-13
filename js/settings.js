import { storage, showToast, closeModal } from './utils.js';

const idleMs = 5 * 60 * 1000;
let timeout,
  checking = false;
function enabled() {
  return Boolean(storage.get('pinVerifier') || storage.get('appPin'));
}
function idle() {
  clearTimeout(timeout);
  if (enabled() && !document.getElementById('mainApp').classList.contains('hidden'))
    timeout = setTimeout(lock, idleMs);
}
function lock() {
  if (!enabled()) return;
  closeModal();
  document.getElementById('newPin').value = '';
  document.getElementById('mainApp').classList.add('hidden');
  document.getElementById('pinLockScreen').classList.remove('hidden');
  document.getElementById('pinInput').focus();
}
export function loadSettings() {
  const theme = storage.get('theme') || 'default';
  document.getElementById('themeSelect').value = theme;
  applyTheme(theme);
  document.getElementById('enablePin').checked = enabled();
  document.getElementById('pinSettings').classList.toggle('hidden', !enabled());
  if (enabled()) lock();
  else document.getElementById('mainApp').classList.remove('hidden');
  for (const event of ['pointerdown', 'keydown', 'scroll']) document.addEventListener(event, idle, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === 'pinVerifier') location.reload();
  });
  document.getElementById('pinInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') verifyPin();
  });
}
export function togglePinProtection() {
  const input = document.getElementById('enablePin');
  if (!input.checked && enabled()) {
    if (!confirm('Disable the screen lock?')) {
      input.checked = true;
      return;
    }
    for (const key of ['pinVerifier', 'pinEnabled', 'appPin', 'pinRetry']) storage.remove(key);
    clearTimeout(timeout);
    showToast('Screen lock disabled');
  }
  document.getElementById('pinSettings').classList.toggle('hidden', !input.checked);
}
async function verifier(pin, salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))) {
  if (!crypto.subtle) throw new Error('PIN setup requires HTTPS or localhost');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations: 600000 },
    key,
    256,
  );
  return { salt, hash: btoa(String.fromCharCode(...new Uint8Array(bits))) };
}
async function save(pin) {
  storage.set('pinVerifier', await verifier(pin));
  storage.remove('appPin');
  storage.remove('pinEnabled');
  storage.remove('pinRetry');
}
export async function setNewPin() {
  const field = document.getElementById('newPin');
  if (!/^\d{4}$/.test(field.value)) return showToast('PIN must be exactly four digits');
  await save(field.value);
  field.value = '';
  idle();
  showToast('Screen lock enabled');
}
export async function verifyPin() {
  if (checking) return;
  checking = true;
  const error = document.getElementById('pinError');
  try {
    const retry = storage.get('pinRetry') || { count: 0, until: 0 };
    if (Date.now() < retry.until) {
      error.textContent = 'Please wait before trying again.';
      return;
    }
    const input = document.getElementById('pinInput'),
      pin = input.value;
    input.value = '';
    const saved = storage.get('pinVerifier');
    const valid = saved
      ? (await verifier(pin, saved.salt)).hash === saved.hash
      : pin === storage.get('appPin');
    if (!valid) {
      const count = retry.count + 1;
      storage.set('pinRetry', {
        count,
        until: Date.now() + (count < 3 ? 0 : Math.min(60000, 1000 * 2 ** (count - 3))),
      });
      error.textContent = 'Incorrect PIN. Please try again.';
      return;
    }
    if (!saved) await save(pin);
    storage.remove('pinRetry');
    error.textContent = '';
    document.getElementById('pinLockScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
    idle();
  } catch (e) {
    error.textContent = e.message;
  } finally {
    checking = false;
  }
}
export function changeTheme() {
  const theme = document.getElementById('themeSelect').value;
  applyTheme(theme);
  storage.set('theme', theme);
  showToast('Theme changed');
}
function applyTheme(theme) {
  document.body.className = '';
  if (theme !== 'default') document.body.classList.add(`theme-${theme}`);
}
