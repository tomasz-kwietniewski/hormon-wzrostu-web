/**
 * Platform detection and initial screen routing for first-time visitors.
 * Kept DOM-free so it can be unit-tested in Node alongside domain.js.
 */

export function detectPlatform(ua = '', navPlatform = '', maxTouchPoints = 0) {
  const s = String(ua || '');
  if (/iPad|iPhone|iPod/.test(s) || (navPlatform === 'MacIntel' && Number(maxTouchPoints) > 1)) {
    return 'ios';
  }
  if (/Android/i.test(s)) {
    return 'android';
  }
  return 'desktop';
}

/**
 * Decides which screen opens on launch:
 * - Installed Home Screen app, existing data, or explicit browser choice -> 'main'
 * - First visit on iPhone/iPad in browser -> 'install' (Home Screen guide)
 * - First visit on Android in browser -> 'android' (Google Play download screen)
 * - First visit on desktop / unknown device -> 'choose' (Android vs iPhone tiles)
 */
export function initialScreen({ platform, standalone, hasSchedule, browserModeChosen }) {
  if (standalone || hasSchedule || browserModeChosen) return 'main';
  if (platform === 'ios') return 'install';
  if (platform === 'android') return 'android';
  return 'choose';
}
