const $ = id => document.getElementById(id);
const logBox = $('log');
function log(message) { logBox.textContent = `${new Date().toLocaleTimeString()} ${message}\n${logBox.textContent}`.slice(0, 5000); }
function row(target, label, value) {
  const dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.textContent = label; dd.textContent = String(value); target.append(dt, dd);
  return dd;
}

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
$('standalone').textContent = standalone ? 'Режим с домашнего экрана' : 'Режим Safari';
const caps = $('capabilities');
row(caps, 'Защищённый контекст', `${isSecureContext}${location.protocol === 'https:' ? ' (HTTPS)' : ''}`);
row(caps, 'Service Worker API', 'serviceWorker' in navigator);
const swControlled = row(caps, 'Service Worker управляет страницей', !!navigator.serviceWorker?.controller);
const swRegistered = row(caps, 'Регистрация Service Worker', 'serviceWorker' in navigator ? 'проверяется' : 'API недоступен');
row(caps, 'WebRTC', 'RTCPeerConnection' in window);
row(caps, 'Wake Lock API', 'wakeLock' in navigator);
row(caps, 'Оконный режим PWA', standalone);
row(caps, 'Pointer Lock API', 'requestPointerLock' in Element.prototype);
row(caps, 'Точки касания', navigator.maxTouchPoints ?? 'недоступно');
try {
  const codecs = RTCRtpReceiver.getCapabilities('video')?.codecs ?? [];
  const h264 = codecs.filter(codec => codec.mimeType.toLowerCase() === 'video/h264').map(codec => codec.sdpFmtpLine || '(параметры fmtp не показаны)');
  row(caps, 'Возможности H.264 WebRTC', h264.length ? h264.join('; ') : 'не обнаружены');
} catch (error) { row(caps, 'Возможности H.264 WebRTC', `ошибка запроса: ${error.name}`); }

const screenPanel = $('screen');
function updateScreen() {
  const v = window.visualViewport;
  screenPanel.replaceChildren();
  row(screenPanel, 'Область страницы, CSS px', `${innerWidth} × ${innerHeight}`);
  row(screenPanel, 'Видимая область', v ? `${Math.round(v.width)} × ${Math.round(v.height)} @ ${v.scale}x` : 'недоступна');
  row(screenPanel, 'Экран / DPR', `${window.screen.width} × ${window.screen.height} / ${devicePixelRatio}`);
  row(screenPanel, 'Ориентация', window.screen.orientation?.type ?? 'недоступна');
  row(screenPanel, 'Сеть, подсказка браузера', navigator.onLine);
  const safe = getComputedStyle($('safeValues'));
  $('safeValues').textContent = `сверху ${safe.paddingTop}, справа ${safe.paddingRight}, снизу ${safe.paddingBottom}, слева ${safe.paddingLeft}`;
}
updateScreen();
addEventListener('resize', updateScreen);
window.visualViewport?.addEventListener('resize', updateScreen);
addEventListener('orientationchange', updateScreen);

let wakeSentinel, wantsWakeLock = false;
async function acquireWakeLock() {
  if (!wantsWakeLock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  try {
    wakeSentinel = await navigator.wakeLock.request('screen');
    log('Wake Lock получен');
    wakeSentinel.addEventListener('release', () => log('Wake Lock отпущен'));
  } catch (error) { log(`Wake Lock: ${error.name} ${error.message}`); }
}
$('wake').addEventListener('click', () => {
  if (!navigator.wakeLock) return log('Wake Lock API недоступен');
  wantsWakeLock = true;
  acquireWakeLock();
});
document.addEventListener('visibilitychange', () => {
  log(`Видимость страницы: ${document.visibilityState}`);
  updateScreen();
  if (document.visibilityState === 'visible') acquireWakeLock();
});
addEventListener('online', updateScreen);
addEventListener('offline', updateScreen);

$('register').addEventListener('click', async () => {
  if (!('serviceWorker' in navigator)) return log('Service Worker API недоступен; оболочку нельзя кэшировать');
  try {
    await navigator.serviceWorker.register('/sw.js');
    const ready = await navigator.serviceWorker.ready;
    swRegistered.textContent = ready.active?.state ?? 'зарегистрирован';
    swControlled.textContent = !!navigator.serviceWorker.controller;
    log(`Service Worker готов; управляет страницей=${!!navigator.serviceWorker.controller}. Отключите сеть и перезагрузите страницу для проверки кэша.`);
  } catch (error) { log(`Service Worker: ${error.name} ${error.message}`); }
});

const touch = $('touch');
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) touch.addEventListener(type, event => {
  if (type === 'pointermove' && !event.buttons && event.pointerType !== 'touch') return;
  log(`${type} ${event.pointerType} id=${event.pointerId} x=${Math.round(event.clientX)} y=${Math.round(event.clientY)} buttons=${event.buttons}`);
});
const keyboardLog = event => log(`${event.type} code=${event.code} repeat=${event.repeat} shift=${event.shiftKey} ctrl=${event.ctrlKey} alt=${event.altKey} meta=${event.metaKey}`);
$('keyboard').addEventListener('keydown', keyboardLog);
$('keyboard').addEventListener('keyup', keyboardLog);
touch.addEventListener('keydown', keyboardLog);
touch.addEventListener('keyup', keyboardLog);
addEventListener('blur', () => log('Окно потеряло фокус (проверьте отсутствие залипших клавиш)'));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { swControlled.textContent = 'да'; log('Service Worker подключён; перезагрузите страницу перед офлайн-проверкой.'); });
  navigator.serviceWorker.getRegistration().then(reg => { swRegistered.textContent = reg ? reg.active?.state ?? reg.installing?.state ?? 'зарегистрирован' : 'нет'; });
}
