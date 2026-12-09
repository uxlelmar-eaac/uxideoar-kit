/**
 * Pantalla mínima de arranque / recuperación servida por el gateway local en
 * `127.0.0.1:<KIT_UI_PORT>` únicamente cuando el contenedor de la app aún se
 * está iniciando, está detenido o Docker falló.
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
      max-width: 480px;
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
    const containersEl = document.getElementById('containers');
    const startBtn = document.getElementById('startBtn');
    const doctorBtn = document.getElementById('doctorBtn');
    const doctorPanel = document.getElementById('doctorPanel');
    const doctorList = document.getElementById('doctorList');

    let startingManually = false;

    function showError(msg) {
      if (!msg) {
        errorBox.style.display = 'none';
        errorBox.textContent = '';
        return;
      }
      errorBox.style.display = 'block';
      errorBox.textContent = msg;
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

    async function poll() {
      try {
        const gwRes = await fetch('/_kit-gateway/health', { cache: 'no-store' });
        const gw = await gwRes.json();

        if (gw.stackReady) {
          statusTitle.textContent = '¡Listo! Abriendo Uxideoar…';
          statusDetail.textContent = 'Redirigiendo a tu espacio de trabajo.';
          const target = window.location.pathname.startsWith('/app')
            ? window.location.pathname + window.location.search
            : '/app';
          window.location.replace(target);
          return;
        }

        try {
          const stRes = await fetch('/api/kit/status', { cache: 'no-store' });
          if (stRes.ok) {
            const st = await stRes.json();
            renderContainers(st.containers);
          }
        } catch {}

        if (gw.autoStartState === 'starting' || startingManually) {
          spinner.style.display = 'block';
          startBtn.style.display = 'none';
          statusTitle.textContent = 'Iniciando Uxideoar…';
          statusDetail.textContent = 'Levantando base de datos, API y entorno de trabajo.';
          showError(null);
        } else if (gw.autoStartState === 'error') {
          spinner.style.display = 'none';
          startBtn.style.display = 'inline-block';
          startBtn.textContent = 'Reintentar inicio';
          statusTitle.textContent = 'No se pudo iniciar el motor local';
          statusDetail.textContent = 'Verifica que Docker esté abierto y vuelve a intentarlo.';
          showError(gw.autoStartError || 'Error al iniciar el stack.');
        } else {
          spinner.style.display = 'none';
          startBtn.style.display = 'inline-block';
          startBtn.textContent = 'Iniciar Uxideoar';
          statusTitle.textContent = 'Motor local detenido';
          statusDetail.textContent = 'Pulsa el botón para iniciar Uxideoar en este equipo.';
        }
      } catch {
        statusTitle.textContent = 'Conectando con el motor local…';
        statusDetail.textContent = 'Esperando a que el servicio local responda.';
      }
    }

    startBtn.addEventListener('click', async () => {
      startingManually = true;
      startBtn.disabled = true;
      spinner.style.display = 'block';
      showError(null);
      statusTitle.textContent = 'Iniciando Uxideoar…';
      statusDetail.textContent = 'Esto puede tardar unos segundos la primera vez.';
      try {
        const res = await fetch('/api/kit/stack/start', { method: 'POST' });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'No se pudo iniciar el stack.');
        }
      } catch (err) {
        startingManually = false;
        showError(err && err.message ? err.message : String(err));
      } finally {
        startBtn.disabled = false;
      }
    });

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
          li.innerHTML = '<strong>[' + check.status.toUpperCase() + '] ' + check.label + '</strong> — ' + check.detail +
            (check.remediation ? '<br/><span style="color:var(--muted)">' + check.remediation + '</span>' : '');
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
