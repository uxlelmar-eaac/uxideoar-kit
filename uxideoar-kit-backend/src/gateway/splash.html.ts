/**
 * Pantalla mínima de arranque, vinculación inicial y recuperación servida por
 * el gateway local en `127.0.0.1:<KIT_UI_PORT>` únicamente cuando el contenedor
 * de la app aún no está listo, requiere iniciar sesión en la nube o Docker falló.
 *
 * En cuanto la app responde en el puerto interno, recarga automáticamente en
 * `/app` sin intervención del usuario.
 */
export const renderSplashHtml = (): string => `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Uxideoar — Iniciando motor local</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #0f111a;
      --surface: #171a26;
      --surface-soft: rgba(255, 255, 255, 0.03);
      --border: rgba(255, 255, 255, 0.1);
      --ink: #f3f5fc;
      --muted: #98a2b8;
      --brand: #5b4ef0;
      --brand-hover: #6c60ff;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
    }
    @media (prefers-color-scheme: light) {
      :root {
        --bg: #f4f5fb;
        --surface: #ffffff;
        --surface-soft: rgba(15, 17, 26, 0.03);
        --border: rgba(15, 17, 26, 0.1);
        --ink: #121526;
        --muted: #5a6378;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
    }
    .card {
      width: 100%;
      max-width: 500px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 18px 50px rgba(0, 0, 0, 0.25);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }
    .logo {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: linear-gradient(135deg, #4c3fd9, #7c6ff6);
      display: grid;
      place-items: center;
      color: #fff;
      font-weight: 800;
      font-size: 18px;
    }
    h1 {
      margin: 0;
      font-size: 19px;
      font-weight: 700;
    }
    .subtitle {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--muted);
    }
    .statusRow {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      margin: 16px 0;
    }
    .spinner {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2.5px solid var(--border);
      border-top-color: var(--brand);
      animation: spin 0.8s linear infinite;
      flex-shrink: 0;
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .dot.ok { background: var(--ok); }
    .dot.warn { background: var(--warn); }
    .dot.err { background: var(--err); }
    @keyframes spin { to { transform: rotate(360deg); } }
    .containers {
      list-style: none;
      margin: 0 0 16px;
      padding: 0;
      display: grid;
      gap: 6px;
    }
    .containers li {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }
    .containers code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .errorBox {
      display: none;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid rgba(239, 68, 68, 0.35);
      background: rgba(239, 68, 68, 0.1);
      color: var(--err);
      font-size: 13px;
      margin-bottom: 16px;
      white-space: pre-wrap;
    }
    .authPanel {
      display: none;
      padding: 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface-soft);
      margin-bottom: 16px;
    }
    .authPanel p {
      margin: 0 0 12px;
      font-size: 13.5px;
      line-height: 1.45;
      color: var(--muted);
    }
    .pairActiveBox {
      display: none;
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
    }
    .pairCode {
      display: inline-block;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.12em;
      padding: 8px 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg);
      margin: 4px 0 12px;
    }
    .pairLink {
      display: inline-block;
      color: #8b82ff;
      font-size: 13.5px;
      font-weight: 600;
      text-decoration: none;
      margin-bottom: 12px;
    }
    .pairLink:hover { text-decoration: underline; }
    .pairHint {
      font-size: 12.5px;
      color: var(--muted);
      margin: 0 0 12px;
    }
    .advancedDetails {
      margin-top: 12px;
      font-size: 12.5px;
      color: var(--muted);
    }
    .advancedDetails summary {
      cursor: pointer;
      user-select: none;
    }
    .advancedDetails input {
      width: 100%;
      margin-top: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink);
      font-size: 13px;
    }
    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    button {
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary {
      background: var(--brand);
      color: #fff;
    }
    button.primary:hover:not(:disabled) { background: var(--brand-hover); }
    button.secondary {
      background: transparent;
      color: var(--ink);
      border-color: var(--border);
    }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .doctor {
      display: none;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      font-size: 12.5px;
    }
    .doctor ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
      display: grid;
      gap: 6px;
    }
    .doctor li {
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <div class="logo">U</div>
      <div>
        <h1>Uxideoar</h1>
        <p class="subtitle">Aplicación local</p>
      </div>
    </div>

    <div class="statusRow" id="statusRow">
      <div class="spinner" id="spinner"></div>
      <div>
        <strong id="statusTitle">Iniciando Uxideoar…</strong>
        <div class="subtitle" id="statusDetail">Preparando contenedores locales. Entrarás automáticamente a la app.</div>
      </div>
    </div>

    <div class="errorBox" id="errorBox"></div>

    <section class="authPanel" id="authPanel">
      <p id="authIntro">
        Inicia sesión en Uxideoar Web para vincular este equipo y activar el motor local.
      </p>
      <div class="actions">
        <button class="primary" id="pairStartBtn" type="button">Iniciar sesión y vincular</button>
      </div>

      <div class="pairActiveBox" id="pairActiveBox">
        <div class="subtitle">Código de vinculación</div>
        <div class="pairCode" id="pairCode"></div>
        <div>
          <a class="pairLink" id="pairOpenLink" href="#" target="_blank" rel="noopener noreferrer">
            Abrir Uxideoar Web para autorizar ↗
          </a>
        </div>
        <p class="pairHint" id="pairHint">
          Autoriza este equipo en la pestaña que se abrió. Detectaremos la vinculación automáticamente.
        </p>
        <div class="actions">
          <button class="primary" id="pairConfirmBtn" type="button">Ya autoricé en la web</button>
          <button class="secondary" id="pairResetBtn" type="button">Generar otro código</button>
        </div>
      </div>

      <details class="advancedDetails">
        <summary>Opciones avanzadas (URL de servidor)</summary>
        <input
          id="cloudUrlInput"
          type="url"
          placeholder="https://api.uxideoar.com (opcional)"
          autocomplete="off"
        />
      </details>
    </section>

    <ul class="containers" id="containers"></ul>

    <div class="actions">
      <button class="primary" id="startBtn" type="button" style="display:none">Iniciar Uxideoar</button>
      <button class="secondary" id="doctorBtn" type="button">Ver diagnóstico</button>
    </div>

    <section class="doctor" id="doctorPanel">
      <strong>Diagnóstico del equipo</strong>
      <ul id="doctorList"></ul>
    </section>
  </main>

  <script>
    const statusTitle = document.getElementById('statusTitle');
    const statusDetail = document.getElementById('statusDetail');
    const spinner = document.getElementById('spinner');
    const errorBox = document.getElementById('errorBox');
    const authPanel = document.getElementById('authPanel');
    const authIntro = document.getElementById('authIntro');
    const pairStartBtn = document.getElementById('pairStartBtn');
    const pairActiveBox = document.getElementById('pairActiveBox');
    const pairCodeEl = document.getElementById('pairCode');
    const pairOpenLink = document.getElementById('pairOpenLink');
    const pairHint = document.getElementById('pairHint');
    const pairConfirmBtn = document.getElementById('pairConfirmBtn');
    const pairResetBtn = document.getElementById('pairResetBtn');
    const cloudUrlInput = document.getElementById('cloudUrlInput');
    const containersEl = document.getElementById('containers');
    const startBtn = document.getElementById('startBtn');
    const doctorBtn = document.getElementById('doctorBtn');
    const doctorPanel = document.getElementById('doctorPanel');
    const doctorList = document.getElementById('doctorList');

    let startingManually = false;
    let manualStartError = null;
    let pairingError = null;
    let activePair = null;
    let pairPollTimer = null;
    let checkingPair = false;

    function showError(msg) {
      if (!msg) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
        return;
      }
      errorBox.style.display = 'block';
      errorBox.textContent = msg;
    }

    function stopPairPolling() {
      if (pairPollTimer) {
        clearInterval(pairPollTimer);
        pairPollTimer = null;
      }
    }

    function resetPairingUi() {
      stopPairPolling();
      activePair = null;
      pairActiveBox.style.display = 'none';
      pairStartBtn.style.display = 'inline-block';
      pairStartBtn.disabled = false;
      pairStartBtn.textContent = 'Iniciar sesión y vincular';
    }

    function renderContainers(list) {
      containersEl.innerHTML = '';
      for (const c of list || []) {
        const li = document.createElement('li');
        const name = document.createElement('code');
        name.textContent = c.name;
        const state = document.createElement('span');
        state.textContent = c.state + (c.health ? ' (' + c.health + ')' : '');
        li.appendChild(name);
        li.appendChild(state);
        containersEl.appendChild(li);
      }
    }

    async function triggerStartStack() {
      startingManually = true;
      manualStartError = null;
      pairingError = null;
      startBtn.disabled = true;
      authPanel.style.display = 'none';
      spinner.style.display = 'block';
      showError(null);
      statusTitle.textContent = 'Iniciando Uxideoar…';
      statusDetail.textContent = 'Esto puede tardar unos segundos la primera vez.';
      try {
        const res = await fetch('/api/kit/stack/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || body.error || 'No se pudo iniciar el stack.');
        }
      } catch (err) {
        startingManually = false;
        manualStartError = err && err.message ? err.message : String(err);
        showError(manualStartError);
      } finally {
        startBtn.disabled = false;
      }
    }

    async function startPairing() {
      pairingError = null;
      showError(null);
      pairStartBtn.disabled = true;
      pairStartBtn.textContent = 'Generando enlace…';
      try {
        const customUrl = cloudUrlInput.value.trim();
        const payload = customUrl ? { cloudApiUrl: customUrl } : {};
        const res = await fetch('/api/kit/cloud/pair/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.message || body.error || 'No se pudo iniciar la vinculación con la nube.');
        }
        activePair = {
          code: body.code,
          connectWebUrl: body.connectWebUrl,
          cloudApiUrl: customUrl || undefined,
        };
        pairCodeEl.textContent = body.code;
        pairOpenLink.setAttribute('href', body.connectWebUrl);
        pairHint.textContent = 'Autoriza este equipo en la pestaña que se abrió. Detectaremos la vinculación automáticamente.';
        pairStartBtn.style.display = 'none';
        pairActiveBox.style.display = 'block';
        window.open(body.connectWebUrl, '_blank', 'noopener,noreferrer');

        stopPairPolling();
        pairPollTimer = setInterval(() => { void checkPairing(false); }, 2500);
      } catch (err) {
        pairingError = err && err.message ? err.message : String(err);
        showError(pairingError);
        pairStartBtn.disabled = false;
        pairStartBtn.textContent = 'Iniciar sesión y vincular';
      }
    }

    async function checkPairing(isManual) {
      if (!activePair || checkingPair) return;
      checkingPair = true;
      if (isManual) {
        pairConfirmBtn.disabled = true;
        pairConfirmBtn.textContent = 'Verificando…';
      }
      try {
        const payload = {
          code: activePair.code,
          ...(activePair.cloudApiUrl ? { cloudApiUrl: activePair.cloudApiUrl } : {}),
        };
        const res = await fetch('/api/kit/cloud/pair/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(body.message || body.error || 'El código expiró o no es válido. Genera uno nuevo.');
        }
        if (body.status === 'approved') {
          resetPairingUi();
          statusTitle.textContent = '¡Cuenta vinculada!';
          statusDetail.textContent = 'Iniciando el motor local de Uxideoar…';
          await triggerStartStack();
          return;
        }
        if (isManual) {
          pairHint.textContent = 'Aún pendiente de aprobación en la web. Inicia sesión y autoriza el código en la pestaña abierta.';
        }
      } catch (err) {
        stopPairPolling();
        pairingError = err && err.message ? err.message : String(err);
        showError(pairingError);
      } finally {
        checkingPair = false;
        if (isManual) {
          pairConfirmBtn.disabled = false;
          pairConfirmBtn.textContent = 'Ya autoricé en la web';
        }
      }
    }

    async function poll() {
      try {
        const gwRes = await fetch('/_kit-gateway/health', { cache: 'no-store' });
        const gw = await gwRes.json();

        if (gw.stackReady) {
          stopPairPolling();
          statusTitle.textContent = '¡Listo! Abriendo Uxideoar…';
          statusDetail.textContent = 'Redirigiendo a tu espacio de trabajo.';
          const target = window.location.pathname.startsWith('/app')
            ? window.location.pathname + window.location.search
            : '/app';
          window.location.replace(target);
          return;
        }

        let cloud = null;
        try {
          const [stRes, cloudRes] = await Promise.all([
            fetch('/api/kit/status', { cache: 'no-store' }),
            fetch('/api/kit/cloud/status', { cache: 'no-store' }),
          ]);
          if (stRes.ok) {
            const st = await stRes.json();
            renderContainers(st.containers);
          }
          if (cloudRes.ok) {
            cloud = await cloudRes.json();
          }
        } catch {}

        const needsAuth =
          (cloud && cloud.kitMode === 'cloud-agent' && !cloud.linked) ||
          (!cloud && gw.autoStartState === 'auth_required');

        if (needsAuth && !startingManually) {
          spinner.style.display = 'none';
          startBtn.style.display = 'none';
          authPanel.style.display = 'block';
          statusTitle.textContent = 'Inicia sesión para activar Uxideoar';
          statusDetail.textContent = 'Este equipo aún no está vinculado a tu cuenta en la nube.';
          if (cloud && cloud.cloudWebUrl) {
            authIntro.textContent =
              'Inicia sesión en ' + cloud.cloudWebUrl + ' para vincular este equipo y activar el motor local.';
          }
          showError(pairingError);
          return;
        }

        authPanel.style.display = 'none';

        if (gw.autoStartState === 'starting' || startingManually) {
          spinner.style.display = 'block';
          startBtn.style.display = 'none';
          statusTitle.textContent = 'Iniciando Uxideoar…';
          statusDetail.textContent = 'Levantando base de datos, API y entorno de trabajo.';
          showError(null);
        } else if (manualStartError || gw.autoStartState === 'error') {
          spinner.style.display = 'none';
          startBtn.style.display = 'inline-block';
          startBtn.textContent = 'Reintentar inicio';
          statusTitle.textContent = 'No se pudo iniciar el motor local';
          statusDetail.textContent = 'Verifica que Docker esté abierto y vuelve a intentarlo.';
          showError(manualStartError || gw.autoStartError || 'Error al iniciar el stack.');
        } else {
          spinner.style.display = 'none';
          startBtn.style.display = 'inline-block';
          startBtn.textContent = 'Iniciar Uxideoar';
          statusTitle.textContent = 'Motor local detenido';
          statusDetail.textContent = 'Pulsa el botón para iniciar Uxideoar en este equipo.';
          showError(null);
        }
      } catch {
        statusTitle.textContent = 'Conectando con el motor local…';
        statusDetail.textContent = 'Esperando a que el servicio local responda.';
      }
    }

    pairStartBtn.addEventListener('click', () => { void startPairing(); });
    pairConfirmBtn.addEventListener('click', () => { void checkPairing(true); });
    pairResetBtn.addEventListener('click', () => {
      pairingError = null;
      showError(null);
      resetPairingUi();
      void startPairing();
    });
    startBtn.addEventListener('click', () => { void triggerStartStack(); });

    doctorBtn.addEventListener('click', async () => {
      const visible = doctorPanel.style.display === 'block';
      if (visible) {
        doctorPanel.style.display = 'none';
        return;
      }
      doctorPanel.style.display = 'block';
      doctorList.innerHTML = '<li>Comprobando…</li>';
      try {
        const res = await fetch('/api/kit/doctor', { cache: 'no-store' });
        const report = await res.json();
        doctorList.innerHTML = '';
        for (const check of report.checks || []) {
          const li = document.createElement('li');
          const strong = document.createElement('strong');
          strong.textContent = '[' + check.status.toUpperCase() + '] ' + check.label;
          li.appendChild(strong);
          li.appendChild(document.createTextNode(' — ' + check.detail));
          if (check.remediation) {
            li.appendChild(document.createElement('br'));
            const span = document.createElement('span');
            span.style.color = 'var(--muted)';
            span.textContent = check.remediation;
            li.appendChild(span);
          }
          doctorList.appendChild(li);
        }
      } catch {
        doctorList.innerHTML = '<li>No se pudo consultar el diagnóstico.</li>';
      }
    });

    poll();
    setInterval(poll, 1500);
  </script>
</body>
</html>`;
