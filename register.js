(() => {
  const tip = document.getElementById('home-tip');
  const agent = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const embedded = /Instagram|FBAN|FBAV/i.test(agent);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (tip && !installed && (ios || /Android/i.test(agent) || embedded)) {
    const dismissed = 'winter-notebook-home-tip-dismissed';
    let show = true;
    try { show = !localStorage.getItem(dismissed); } catch {}
    if (show) {
      const steps = ios ? 'Safari에서 공유 → 홈 화면에 추가' : 'Chrome 메뉴에서 홈 화면에 추가 또는 앱 설치';
      document.getElementById('home-steps').textContent = embedded ? '외부 브라우저로 열기 → ' + steps : steps;
      tip.hidden = false;
      document.getElementById('home-close').addEventListener('click', () => {
        tip.hidden = true;
        try { localStorage.setItem(dismissed, '1'); } catch {}
      });
      window.addEventListener('appinstalled', () => { tip.hidden = true; });
    }
  }

  if (!['https:', 'http:'].includes(location.protocol) ||
      !window.isSecureContext || !('serviceWorker' in navigator)) return;

  const installButton = document.getElementById('install-app');
  if (installButton) {
    let installPrompt;

    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      installButton.hidden = false;
    });

    installButton.addEventListener('click', async () => {
      if (!installPrompt) return;
      const prompt = installPrompt;
      installPrompt = undefined;
      installButton.hidden = true;
      try {
        await prompt.prompt();
      } catch (error) {
        console.warn('Could not open the installation prompt.', error);
      }
    });

    window.addEventListener('appinstalled', () => {
      installPrompt = undefined;
      installButton.hidden = true;
    });
  }

  const serviceWorker = navigator.serviceWorker;
  const status = document.getElementById('offline-status');
  const noticeKey = 'winter-notebook-offline-confirmed';
  const queried = new WeakSet();

  function checkOfflineReady() {
    const controller = serviceWorker.controller;
    if (!status || !controller || queried.has(controller)) return;
    queried.add(controller);

    const channel = new MessageChannel();
    const timeout = setTimeout(() => channel.port1.close(), 5000);
    channel.port1.onmessage = event => {
      clearTimeout(timeout);
      channel.port1.close();
      const version = event.data;
      if (typeof version !== 'string' || controller !== serviceWorker.controller) return;
      try {
        if (localStorage.getItem(noticeKey) === version) return;
        localStorage.setItem(noticeKey, version);
      } catch {
        // The offline cache can be usable even when page storage is restricted.
      }
      status.textContent = '오프라인 사용 준비 완료';
      setTimeout(() => { status.textContent = ''; }, 7000);
    };
    controller.postMessage('check-notebook-cache', [channel.port2]);
  }

  serviceWorker.addEventListener('controllerchange', checkOfflineReady);
  serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(checkOfflineReady).catch(error => {
    console.warn('Could not enable offline use.', error);
  });
})();
