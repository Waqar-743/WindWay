/** Stores the whole game on the device after the first visit, without competing with the first race. */
export function installOffline() {
  const android = Boolean(window.WindwayNative || window.WindwayAndroidHost);
  if (!import.meta.env.PROD || android || !('serviceWorker' in navigator)) return;
  const start = async () => {
    try {
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const { active } = await navigator.serviceWorker.ready;
      const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      if (!saver) active?.postMessage('store-game');
    } catch { /* The game still plays online. */ }
  };
  if (document.readyState === 'complete') setTimeout(start, 1500);
  else window.addEventListener('load', () => setTimeout(start, 1500), { once: true });
}
