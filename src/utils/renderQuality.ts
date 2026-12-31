interface DeviceHints extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
}

export interface RenderQuality {
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  prefetch: boolean;
  /** A phone with plenty of memory and cores: it gets full-size pictures and a sharper automatic picture. */
  strong?: boolean;
  phone?: boolean;
  budget?: boolean;
}

let appBudget: boolean | undefined;
function nativeBudget() {
  if (appBudget !== undefined || !window.WindwayAndroidHost) return appBudget;
  try {
    const hint = JSON.parse(window.WindwayAndroidHost.getDeviceInfo()).budgetDevice;
    if (typeof hint === 'boolean') appBudget = hint;
  } catch { /* Older hosts can omit the hint. */ }
  return appBudget;
}

export function getRenderQuality(): RenderQuality {
  const device = navigator as DeviceHints;
  const touchDevice = window.matchMedia('(pointer: coarse)').matches;
  const android = /Android/i.test(device.userAgent);
  const phone = android || touchDevice && /iPhone|iPad|Mobile/i.test(device.userAgent);
  // WebView often omits deviceMemory. Eight logical cores alone say little
  // about graphics throughput on an entry-level Android device.
  const limitedMemory = android && (nativeBudget() ?? (device.deviceMemory ?? 0) < 8);
  const budget = android && (limitedMemory || (device.hardwareConcurrency ?? 0) < 8);
  const lowMemory = device.deviceMemory !== undefined && device.deviceMemory <= 4;
  const lowCpu = device.hardwareConcurrency !== undefined && device.hardwareConcurrency <= 4;
  const constrained = budget || lowMemory || lowCpu || !!device.connection?.saveData;
  const veryLimited = (device.deviceMemory !== undefined && device.deviceMemory <= 2)
    || (device.hardwareConcurrency !== undefined && device.hardwareConcurrency <= 2);
  const fastConnection = device.connection?.effectiveType === '4g';

  return {
    phone, budget,
    // A touch screen alone does not imply a weak GPU. Keep mobile cars and
    // road markings sharp; auto mode can reduce resolution under real load.
    dpr: constrained ? [1, 1.15] : touchDevice ? [1, 1.35] : [1, 1.5],
    shadows: !veryLimited,
    shadowMapSize: constrained ? 512 : 1024,
    antialias: !veryLimited,
    // Unknown connections load only the selected car. Even capable devices
    // should not compete with interaction or hidden tabs for bandwidth.
    strong: touchDevice && !constrained && (android || (device.deviceMemory ?? 0) >= 8) && (device.hardwareConcurrency ?? 0) >= 8,
    prefetch: !constrained && fastConnection && document.visibilityState === 'visible',
  };
}
