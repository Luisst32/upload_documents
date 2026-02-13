async function loadDocker() {
    isTrashMode = false;
    currentFolderId = null;

    if (typeof setActiveSidebar === 'function') {
        currentView = 'docker';
        setActiveSidebar('nav-docker');
    }

    const explorer = document.getElementById('file-explorer');
    explorer.className = 'row g-3';

    explorer.innerHTML = '<div class="col-12 text-center py-5"><div class="spinner-border text-primary"></div><p>Cargando Contenedores...</p></div>';

    const upBtn = document.getElementById('btn-upload');
    if (upBtn) upBtn.disabled = true;

    if (window.dockerStatsInterval) clearInterval(window.dockerStatsInterval);

    try {
        const response = await fetch('/api/docker/containers', {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });

        if (response.status === 403) {
            explorer.innerHTML = '<div class="col-12"><div class="alert alert-warning">Acceso denegado: Solo administradores.</div></div>';
            return;
        }

        if (!response.ok) throw new Error("Error loading containers");

        const data = await response.json();

        if (data.error) {
            explorer.innerHTML = `<div class="col-12"><div class="alert alert-danger">${data.error}</div></div>`;
            return;
        }

        renderContainers(data.containers, explorer);

        const runningIds = data.containers
            .filter(c => c.status.startsWith('Up') || c.status === 'running')
            .map(c => c.id);

        // Initial Fetch
        runningIds.forEach(fetchContainerStats);

        // Fetch players for Minecraft containers
        data.containers.forEach(c => {
            if ((c.status.startsWith('Up') || c.status === 'running') && c.is_minecraft) {
                fetchMinecraftPlayers(c.id);
            }
        });

        // Start Polling (Real-time updates via AJAX) - Every 3 seconds
        window.dockerStatsInterval = setInterval(() => {
            if (document.getElementById('file-explorer')) {
                runningIds.forEach(fetchContainerStats);

                // Refresh Minecraft Players
                data.containers.forEach(c => {
                    if ((c.status.startsWith('Up') || c.status === 'running') && c.is_minecraft) {
                        fetchMinecraftPlayers(c.id);
                    }
                });
            } else {
                clearInterval(window.dockerStatsInterval);
            }
        }, 3000);

    } catch (e) {
        console.error(e);
        explorer.innerHTML = `<div class="col-12"><div class="alert alert-danger">${e.message}</div></div>`;
    }
}

function renderContainers(containers, containerEl) {
    if (!containers || containers.length === 0) {
        containerEl.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-box-seam display-1"></i><p>No hay contenedores detectados.</p></div>';
        return;
    }

    let html = '<div class="col-12 mb-3"><h4>Contenedores Docker</h4></div>';

    containers.forEach(c => {
        const isRunning = c.status.startsWith('Up') || c.status === 'running';
        const badgeClass = isRunning ? 'bg-success' : 'bg-secondary';
        const statusText = isRunning ? 'Ejecutando' : 'Detenido';
        const isMc = c.is_minecraft || false;
        const rconPw = c.rcon_password || '';

        let statsBadges = '';
        if (isRunning) {
            statsBadges = `
                <div class="mt-2 d-flex flex-wrap gap-2" id="stats-${c.id}">
                    <span class="badge bg-dark border border-secondary text-light"><i class="bi bi-cpu"></i> ...%</span>
                    <span class="badge bg-dark border border-secondary text-light"><i class="bi bi-memory"></i> ...</span>
                </div>
                <div class="mt-2" id="mc-players-${c.id}" style="display: ${isMc ? 'block' : 'none'}">
                     <span class="badge bg-success border border-light text-white"><i class="bi bi-controller"></i> Buscando...</span>
                </div>
            `;
        }

        const actionBtn = isRunning
            ? `<button class="btn btn-sm btn-outline-danger w-100" onclick="stopContainer('${c.id}')"><i class="bi bi-stop-circle"></i> Detener</button>`
            : `<button class="btn btn-sm btn-outline-success flex-grow-1" onclick="startContainer('${c.id}')"><i class="bi bi-play-circle"></i> Iniciar</button>`;

        const safeName = c.name.replace(/'/g, "\\'");
        const safePw = rconPw.replace(/'/g, "\\'");

        const consoleBtn = isRunning
            ? `<button class="btn btn-sm btn-outline-light text-dark border-secondary ms-2" onclick="openConsole('${c.id}', '${safeName}', ${isMc}, '${safePw}')" title="Abrir Consola"><i class="bi bi-terminal"></i></button>`
            : '';

        const logsBtn = `<button class="btn btn-sm btn-outline-light text-dark border-secondary ms-2" onclick="openLogs('${c.id}', '${safeName}')" title="Ver Logs"><i class="bi bi-card-text"></i></button>`;

        html += `
        <div class="col-12 col-md-6 col-xl-4">
            <div class="card h-100 shadow-sm border-0">
                <div class="card-body">
                    <div class="d-flex justify-content-between align-items-start mb-3">
                        <div style="min-width: 0; flex: 1; margin-right: 10px;">
                            <h5 class="card-title text-truncate fw-bold mb-0" title="${c.name}">${c.name}</h5>
                            <small class="text-muted">${c.image}</small>
                             ${statsBadges}
                        </div>
                        <span class="badge ${badgeClass}">${statusText}</span>
                    </div>
                    <div class="bg-light rounded p-2 mb-3">
                        <code class="text-dark small d-block">ID: ${c.id}</code>
                        <small class="text-muted d-block mt-1">Puertos: ${c.ports.substring(0, 50)}${c.ports.length > 50 ? '...' : ''}</small>
                    </div>
                    <div class="d-flex">
                        ${actionBtn}
                        ${consoleBtn}
                        ${logsBtn}
                    </div>
                </div>
            </div>
        </div>`;
    });

    containerEl.innerHTML = html;
}

async function fetchContainerStats(id) {
    try {
        const res = await fetch(`/api/docker/containers/${id}/stats`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            const data = await res.json();
            const statsEl = document.getElementById(`stats-${id}`);
            if (statsEl) {
                const memMB = (data.memory_usage / 1024 / 1024).toFixed(0);
                const memLimitMB = (data.memory_limit / 1024 / 1024).toFixed(0);
                statsEl.innerHTML = `
                    <span class="badge bg-dark border border-secondary text-light" title="CPU Usage"><i class="bi bi-cpu text-info"></i> ${data.cpu_percent}%</span>
                    <span class="badge bg-dark border border-secondary text-light" title="Memory Usage"><i class="bi bi-memory text-warning"></i> ${memMB} / ${memLimitMB} MB</span>
                `;
            }
        }
    } catch (e) { console.error("Stats error", e); }
}

async function fetchMinecraftPlayers(id) {
    try {
        const res = await fetch(`/api/docker/containers/${id}/players`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            const data = await res.json();
            const playersEl = document.getElementById(`mc-players-${id}`);
            if (playersEl) {
                if (data.max > 0) {
                    const playersList = data.players.length > 0 ? ': ' + data.players.join(', ') : '';
                    const title = data.players.length > 0 ? `Jugadores: ${data.players.join('\n')}` : 'Sin jugadores';

                    playersEl.style.display = 'block';
                    playersEl.innerHTML = `
                        <span class="badge bg-success border border-light text-white" title="${title}">
                            <i class="bi bi-controller"></i> ${data.count} / ${data.max} Jugadores${playersList}
                        </span>
                     `;
                } else if (data.raw) {
                    playersEl.innerHTML = `<span class="badge bg-warning text-dark"><i class="bi bi-exclamation-circle"></i> Error RCON</span>`;
                    console.warn("RCON Parse Error:", data.raw);
                }
            }
        }
    } catch (e) { }
}


async function startContainer(id) {
    if (!confirm("¿Iniciar contenedor?")) return;
    try {
        const res = await fetch(`/api/docker/containers/${id}/start`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadDocker();
        else alert("Error al iniciar");
    } catch (e) { console.error(e); }
}

async function stopContainer(id) {
    if (!confirm("¿Detener contenedor?")) return;
    try {
        const res = await fetch(`/api/docker/containers/${id}/stop`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadDocker();
        else alert("Error al detener");
    } catch (e) { console.error(e); }
}

let currentConsoleId = null;

function openConsole(id, name, isMcInitial, rconPwInitial) {
    currentConsoleId = id;
    document.getElementById('consoleContainerName').textContent = name;
    document.getElementById('consoleOutput').innerHTML = '<span class="text-muted">Conectado al contenedor. Escribe un comando...</span>';
    document.getElementById('consoleInput').value = '';

    const checkbox = document.getElementById('minecraftMode');
    const wrapper = checkbox.parentElement;

    let pwInput = document.getElementById('rconPasswordInput');
    if (!pwInput) {
        const div = document.createElement('div');
        div.className = 'mt-2 mb-2 rcon-settings collapse';
        div.id = 'rconSettingsDiv';

        // High visibility colors: bg-light, text-dark
        div.innerHTML = `
            <div class="input-group input-group-sm">
                <span class="input-group-text bg-secondary text-white border-light">RCON Pass</span>
                <input type="password" id="rconPasswordInput" class="form-control bg-light text-dark border-light fw-bold shadow-none" placeholder="Default: minecraft">
                <button class="btn btn-primary" type="button" onclick="saveRconSettings('${id}', '${name}')"><i class="bi bi-save"></i> Guardar</button>
            </div>
        `;
        wrapper.insertAdjacentElement('afterend', div);
        pwInput = document.getElementById('rconPasswordInput');
    } else {
        const btn = document.querySelector('#rconSettingsDiv button');
        if (btn) btn.onclick = () => saveRconSettings(id, name);
    }

    // Initial State - Ensure checkbox reflects reality
    checkbox.checked = isMcInitial;
    pwInput.value = rconPwInitial || '';

    const settingsDiv = document.getElementById('rconSettingsDiv');
    // Force show if active, otherwise hide
    if (isMcInitial) settingsDiv.classList.add('show');
    else settingsDiv.classList.remove('show');

    checkbox.onclick = async function () {
        const isChecked = checkbox.checked;
        if (isChecked) settingsDiv.classList.add('show');
        else settingsDiv.classList.remove('show');

        // Save toggle state immediately without requiring button press, but keep silent about password
        await saveRconSettings(id, name, true);
    };

    const modalEl = document.getElementById('dockerConsoleModal');
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
    setTimeout(() => document.getElementById('consoleInput').focus(), 500);

    // Refresh main list on close to persist settings in the 'Open Console' button arguments
    modalEl.addEventListener('hidden.bs.modal', function () {
        loadDocker();
    }, { once: true });
}

async function saveRconSettings(id, name, silent = false) {
    const mcCheck = document.getElementById('minecraftMode');
    const pwInput = document.getElementById('rconPasswordInput');

    const isChecked = mcCheck.checked;
    const password = pwInput.value;

    try {
        await fetch(`/api/docker/containers/${id}/settings`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                is_minecraft: isChecked,
                name: name,
                rcon_password: password
            })
        });

        // Update players badge visibility
        const playersEl = document.getElementById(`mc-players-${id}`);
        if (playersEl) playersEl.style.display = isChecked ? 'block' : 'none';

        // Feedback if not silent
        if (!silent && pwInput) {
            pwInput.classList.add('is-valid');
            setTimeout(() => pwInput.classList.remove('is-valid'), 2000);
        }

    } catch (e) {
        console.error("Error saving setting", e);
        if (pwInput && !silent) pwInput.classList.add('is-invalid');
    }
}

async function sendDockerCommand() {
    const input = document.getElementById('consoleInput');
    const outputDiv = document.getElementById('consoleOutput');
    const mcCheck = document.getElementById('minecraftMode');
    const isMinecraft = mcCheck ? mcCheck.checked : false;
    const cmd = input.value.trim();

    if (!cmd || !currentConsoleId) return;

    const prefix = isMinecraft ? '(MC) $ ' : '$ ';
    outputDiv.innerHTML += `<div class="mt-2 text-warning">${prefix}${escapeHtml(cmd)}</div>`;
    input.value = '';
    outputDiv.scrollTop = outputDiv.scrollHeight;

    try {
        const res = await fetch(`/api/docker/containers/${currentConsoleId}/exec`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ command: cmd, is_minecraft: isMinecraft })
        });

        const data = await res.json();
        if (data.error) {
            outputDiv.innerHTML += `<div class="text-danger">${escapeHtml(data.error)}</div>`;
        } else {
            outputDiv.innerHTML += `<div class="${data.exit_code === 0 ? 'text-white' : 'text-danger'}">${escapeHtml(data.output)}</div>`;
            if (data.exit_code !== 0) outputDiv.innerHTML += `<div class="text-danger small">Exit Code: ${data.exit_code}</div>`;
        }
    } catch (e) {
        outputDiv.innerHTML += `<div class="text-danger">Error de conexión: ${e.message}</div>`;
    }
    outputDiv.scrollTop = outputDiv.scrollHeight;
    input.focus();
}

let currentLogsId = null;
let logsInterval = null;

function openLogs(id, name) {
    currentLogsId = id;
    document.getElementById('logsContainerName').textContent = name;
    document.getElementById('logsOutput').innerHTML = '<div class="text-center text-muted py-5"><div class="spinner-border text-light"></div></div>';

    const modalEl = document.getElementById('dockerLogsModal');
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
    refreshLogs();

    if (logsInterval) clearInterval(logsInterval);
    logsInterval = setInterval(refreshLogs, 2000);

    modalEl.addEventListener('hidden.bs.modal', function () {
        if (logsInterval) {
            clearInterval(logsInterval);
            logsInterval = null;
        }
        currentLogsId = null;
    }, { once: true });
}

async function refreshLogs() {
    if (!currentLogsId) return;
    const outputDiv = document.getElementById('logsOutput');
    const isAtBottom = outputDiv.scrollHeight - outputDiv.scrollTop <= outputDiv.clientHeight + 50;

    try {
        const res = await fetch(`/api/docker/containers/${currentLogsId}/logs`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        const data = await res.json();

        if (data.error) {
            outputDiv.innerHTML = `<div class="text-danger">${escapeHtml(data.error)}</div>`;
        } else {
            outputDiv.textContent = data.logs || "No hay logs disponibles.";
            if (isAtBottom) outputDiv.scrollTop = outputDiv.scrollHeight;
        }
    } catch (e) { console.error(e); }
}

function escapeHtml(text) {
    if (!text) return "";
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
