let currentFolderId = null;
let isTrashMode = false;
let currentView = 'drive'; // drive, starred, trash, docker

function setActiveSidebar(id) {
    document.querySelectorAll('.list-group-item').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.list-group-item').forEach(el => el.classList.remove('text-white'));

    // Add active to current
    const el = document.getElementById(id);
    if (el) {
        el.classList.add('active');
        el.classList.remove('text-dark', 'text-danger');
    }
}

async function loadTrash() {
    isTrashMode = true;
    currentView = 'trash';
    setActiveSidebar('nav-trash');
    currentFolderId = null;
    const explorer = document.getElementById('file-explorer');
    const breadcrumbList = document.getElementById('breadcrumb-list');

    explorer.innerHTML = '<div class="col-12 text-center py-5 text-muted"><div class="spinner-border text-primary" role="status"></div><p class="mt-2">Cargando Papelera...</p></div>';

    try {
        const response = await fetch('/api/folders/recycle-bin', {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });

        if (!response.ok) throw new Error("Error loading trash");

        const data = await response.json();

        // Use generic render but with trash flag
        renderExplorer(data, explorer, breadcrumbList);

        // Disable upload button in trash
        const upBtn = document.getElementById('btn-upload');
        if (upBtn) upBtn.disabled = true;
        const newFolderBtn = document.getElementById('btn-new-folder');
        if (newFolderBtn) newFolderBtn.disabled = true;

    } catch (e) {
        console.error(e);
        explorer.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
    }
}

async function loadFolder(folderId) {
    isTrashMode = false;
    currentView = 'drive';
    setActiveSidebar('nav-drive');
    const upBtn = document.getElementById('btn-upload');
    if (upBtn) upBtn.disabled = false;
    const newFolderBtn = document.getElementById('btn-new-folder');
    if (newFolderBtn) newFolderBtn.disabled = false;

    currentFolderId = folderId;
    const explorer = document.getElementById('file-explorer');
    const breadcrumbList = document.getElementById('breadcrumb-list');

    // Skeleton / Loader
    explorer.innerHTML = '<div class="col-12 text-center py-5 text-muted"><div class="spinner-border text-primary" role="status"></div><p class="mt-2">Cargando...</p></div>';

    try {
        const url = folderId ? `/api/folders/${folderId}` : '/api/folders/';
        const response = await fetch(url, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });

        if (response.status === 401) {
            window.location.href = '/login';
            return;
        }

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.detail || `Error ${response.status}`);
        }

        const data = await response.json();

        // Update Storage Widget
        if (data.storage_limit > 0) {
            const used = data.storage_used || 0;
            const limit = data.storage_limit;

            // Store for validation
            window.storageDetails = { used: used, limit: limit };

            const percent = Math.min(100, Math.round((used / limit) * 100));

            const progBar = document.getElementById('storage-progress');
            const progText = document.getElementById('storage-text');

            if (progBar) progBar.style.width = `${percent}%`;
            if (progText) progText.textContent = `${formatBytes(used)} de ${formatBytes(limit)} usados`;
        }

        renderExplorer(data, explorer, breadcrumbList);
    } catch (error) {
        console.error(error);
        explorer.innerHTML = `<div class="alert alert-danger w-100">Error cargando contenido: ${error.message}</div>`;
    }
}

async function loadStarredPage() {
    isTrashMode = false;
    currentView = 'starred';
    setActiveSidebar('btn-starred-nav');
    currentFolderId = null;
    const explorer = document.getElementById('file-explorer');
    const breadcrumbList = document.getElementById('breadcrumb-list');

    explorer.innerHTML = '<div class="col-12 text-center py-5 text-muted"><div class="spinner-border text-primary" role="status"></div><p class="mt-2">Cargando Destacados...</p></div>';

    try {
        const response = await fetch('/api/folders/starred', {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });

        if (!response.ok) throw new Error("Error loading starred items");

        const data = await response.json();

        // Use generic render
        renderExplorer(data, explorer, breadcrumbList);

        // Update breadcrumb for Starred
        breadcrumbList.innerHTML = `<li class="breadcrumb-item active text-warning"><i class="bi bi-star-fill me-1"></i> Destacados</li>`;

    } catch (e) {
        console.error(e);
        explorer.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
    }
}

// Bulk Selection State
let selectedFolders = new Set();
let selectedFiles = new Set();
let clipboard = { action: null, type: null, id: null }; // { action: 'cut'|'copy', type: 'file'|'folder', id: int }

function renderExplorer(data, explorer, breadcrumbList) {
    explorer.innerHTML = '';

    // Add Paste Button logic here or globally? Let's add it globally but manage visibility.
    // Check if Paste Button exists, if not create it
    let pasteBtn = document.getElementById('fab-paste-btn');
    if (!pasteBtn) {
        explorer.parentNode.insertAdjacentHTML('beforeend', `
            <button id="fab-paste-btn" class="btn btn-primary rounded-pill px-4 py-2 fab-paste d-none" onclick="pasteFromClipboard()">
                <i class="bi bi-clipboard me-2"></i>Pegar aquí
            </button>
        `);
    }
    updatePasteButton();

    // Reset selection on load (or keep? usually reset on nav)
    if (currentFolderId !== window.lastFolderId) {
        selectedFolders.clear();
        selectedFiles.clear();
        updateBulkToolbar();
    }
    window.lastFolderId = currentFolderId;

    // 1. Breadcrumbs
    let breadHtml = `<li class="breadcrumb-item"><a href="#" onclick="loadFolder(null)" class="text-decoration-none">Mi Unidad</a></li>`;
    if (isTrashMode) {
        breadHtml = `<li class="breadcrumb-item active text-danger">Papelera</li>`;
    } else {
        data.breadcrumbs.forEach(b => {
            breadHtml += `<li class="breadcrumb-item"><a href="#" onclick="loadFolder(${b.id})" class="text-decoration-none">${b.name}</a></li>`;
        });
    }
    breadcrumbList.innerHTML = breadHtml;

    // 2. Empty State
    if (data.folders.length === 0 && data.files.length === 0) {
        explorer.innerHTML = `
            <div class="col-12 py-5 text-center text-muted">
                <i class="bi bi-folder2-open display-1 text-secondary opacity-25"></i>
                <p class="mt-3">${isTrashMode ? 'La papelera está vacía' : 'Esta carpeta está vacía'}</p>
            </div>`;
        return;
    }

    // 3. Render Folders
    data.folders.forEach(folder => {
        // ... (existing code variables)
        const div = document.createElement('div');
        div.className = 'col';
        const isSelected = selectedFolders.has(folder.id);
        const isStarred = folder.is_starred || false;

        let actions = `
            <li><a class="dropdown-item" href="#" onclick="attachDoc(${folder.id})"><i class="bi bi-paperclip me-2 text-primary"></i>Asociar Documento</a></li>
            <li><a class="dropdown-item" href="#" onclick="toggleStar('folder', ${folder.id})"><i class="bi ${isStarred ? 'bi-star-fill text-warning' : 'bi-star'} me-2"></i>${isStarred ? 'Quitar de Destacados' : 'Añadir a Destacados'}</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item" href="#" onclick="addToClipboard('cut', 'folder', ${folder.id})"><i class="bi bi-scissors me-2 text-warning"></i>Cortar</a></li>
            <li><a class="dropdown-item" href="#" onclick="addToClipboard('copy', 'folder', ${folder.id})"><i class="bi bi-files me-2 text-info"></i>Copiar</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><a class="dropdown-item" href="#" onclick="showProperties('folder', ${folder.id})"><i class="bi bi-info-circle me-2 text-primary"></i>Propiedades</a></li>
            <li><a class="dropdown-item text-danger" href="#" onclick="deleteFolder(${folder.id}, '${folder.name}')"><i class="bi bi-trash me-2"></i>Eliminar</a></li>
        `;

        if (isTrashMode) {
            actions = `
                <li><a class="dropdown-item text-danger" href="#" onclick="deleteFolderForever(${folder.id}, '${folder.name}')"><i class="bi bi-x-circle me-2"></i>Eliminar Definitivamente</a></li>
                 <li><a class="dropdown-item text-success" href="#" onclick="restoreFolder(${folder.id})"><i class="bi bi-arrow-counterclockwise me-2"></i>Restaurar</a></li>
            `;
        }

        div.innerHTML = `
            <div class="card h-100 shadow-sm border-0 file-item folder-card position-relative ${isSelected ? 'border-primary bg-light' : ''}"
                 draggable="${!isTrashMode}"
                 ondragstart="handleDragStart(event, 'folder', ${folder.id})"
                 ondragover="handleDragOver(event)"
                 ondragleave="handleDragLeave(event)"
                 ondrop="handleDrop(event, ${folder.id})">
                
                <!-- Checkbox Overlay -->
                <div class="position-absolute top-0 start-0 m-2 z-2">
                    <input class="form-check-input shadow-sm border-2" type="checkbox" 
                        onchange="toggleSelect('folder', ${folder.id}, this)" 
                        ${isSelected ? 'checked' : ''} onclick="event.stopPropagation()">
                </div>

                <!-- Dropdown Menu -->
                <div class="dropdown position-absolute top-0 end-0 m-2 z-2" onclick="event.stopPropagation()">
                    <button class="btn btn-sm btn-light rounded-circle shadow-sm p-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
                        <i class="bi bi-three-dots-vertical text-secondary"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end shadow-lg border-0">
                        <li><h6 class="dropdown-header">Acciones</h6></li>
                        ${actions}
                    </ul>
                </div>
                
                <div class="card-body text-center d-flex flex-column align-items-center justify-content-center p-3 z-1" onclick="${isTrashMode ? '' : `loadFolder(${folder.id})`}">
                    <i class="bi bi-folder-fill text-warning display-4 mb-2"></i>
                    <h6 class="card-title text-truncate w-100 mb-0 small fw-bold" style="pointer-events: none;">${folder.name}</h6>
                    <small class="text-muted mt-1" style="font-size: 0.7rem; pointer-events: none;">${new Date(folder.created_at).toLocaleDateString()}</small>
                </div>
            </div>
        `;
        explorer.appendChild(div);
    });

    // 4. Render Files
    data.files.forEach(file => {
        const div = document.createElement('div');
        const iconClass = getFileIconClass(file.content_type, file.name);
        const isSelected = selectedFiles.has(file.id);
        const token = localStorage.getItem('token');
        const fileUrl = `/api/ops/file/${file.id}/content?token=${token}`;
        const isStarred = file.is_starred || false;

        // ... (existing view/action logic)
        // Re-construct logic briefly to match structure
        const isPdf = (file.content_type && file.content_type.toLowerCase().includes('pdf')) || file.name.toLowerCase().endsWith('.pdf');
        const isText = (file.content_type && (file.content_type.includes('text') || file.content_type.includes('json'))) || file.name.match(/\.(txt|md|log|py|js|json|xml)$/i);
        const isImage = (file.content_type && file.content_type.includes('image')) || file.name.match(/\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i);
        const isVideo = (file.content_type && file.content_type.includes('video')) || file.name.match(/\.(mp4|webm|ogg|mov)$/i);

        let viewActionHtml = '';
        if ((isPdf || isText || isImage || isVideo) && !isTrashMode) {
            viewActionHtml = `<li><a class="dropdown-item" href="#" onclick="viewFile(${file.id}, '${file.content_type}', '${file.name}')"><i class="bi bi-eye me-2 text-primary"></i>Ver</a></li>
                               <li><hr class="dropdown-divider"></li>`;
        }

        const isViewable = (isPdf || isText || isImage || isVideo) && !isTrashMode;

        let fileActions = `
              ${viewActionHtml}
             <li><a class="dropdown-item" href="${fileUrl}" download="${file.name}"><i class="bi bi-download me-2 text-success"></i>Descargar</a></li>
             <li><a class="dropdown-item" href="#" onclick="toggleStar('file', ${file.id})"><i class="bi ${isStarred ? 'bi-star-fill text-warning' : 'bi-star'} me-2"></i>${isStarred ? 'Quitar de Destacados' : 'Añadir a Destacados'}</a></li>
             <li><hr class="dropdown-divider"></li>
             <li><a class="dropdown-item" href="#" onclick="addToClipboard('cut', 'file', ${file.id})"><i class="bi bi-scissors me-2 text-warning"></i>Cortar</a></li>
             <li><a class="dropdown-item" href="#" onclick="addToClipboard('copy', 'file', ${file.id})"><i class="bi bi-files me-2 text-info"></i>Copiar</a></li>
             <li><hr class="dropdown-divider"></li>
             <li><a class="dropdown-item" href="#" onclick="showProperties('file', ${file.id})"><i class="bi bi-info-circle me-2 text-primary"></i>Propiedades</a></li>
             <li><a class="dropdown-item text-danger" href="#" onclick="deleteFile(${file.id}, '${file.name}')"><i class="bi bi-trash me-2"></i>Eliminar</a></li>
        `;

        if (isTrashMode) {
            fileActions = `
                <li><a class="dropdown-item text-danger" href="#" onclick="deleteFileForever(${file.id}, '${file.name}')"><i class="bi bi-x-circle me-2"></i>Eliminar Definitivamente</a></li>
                <li><a class="dropdown-item text-success" href="#" onclick="restoreFile(${file.id})"><i class="bi bi-arrow-counterclockwise me-2"></i>Restaurar</a></li>
            `;
        }

        div.className = 'col';

        // OnClick logic: If viewable, viewFile. If not, maybe download or show properties? For now, nothing if not viewable.
        const cardClickAction = isViewable ? `viewFile(${file.id}, '${file.content_type}', '${file.name}')` : '';
        const cardCursor = isViewable ? 'cursor: pointer;' : '';

        div.innerHTML = `
            <div class="card h-100 shadow-sm border-0 file-item file-card position-relative ${isSelected ? 'border-primary bg-light' : ''}"
                 draggable="${!isTrashMode}"
                 ondragstart="handleDragStart(event, 'file', ${file.id})">
                
                <!-- Checkbox Overlay -->
                <div class="position-absolute top-0 start-0 m-2 z-2">
                    <input class="form-check-input shadow-sm border-2" type="checkbox" 
                        onchange="toggleSelect('file', ${file.id}, this)" 
                        ${isSelected ? 'checked' : ''} onclick="event.stopPropagation()">
                </div>

                <!-- Dropdown -->
                <div class="dropdown position-absolute top-0 end-0 m-2 z-2" onclick="event.stopPropagation()">
                    <button class="btn btn-sm btn-light rounded-circle shadow-sm p-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
                        <i class="bi bi-three-dots-vertical text-secondary"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end shadow-lg border-0">
                         <!-- File Actions -->
                        ${fileActions}
                    </ul>
                </div>

                <div class="card-body text-center d-flex flex-column align-items-center justify-content-center p-3 z-1" 
                     onclick="${cardClickAction}" style="${cardCursor}">
                    ${isImage
                ? `<div class="w-100 h-100 mb-2 rounded overflow-hidden position-relative d-flex align-items-center justify-content-center" style="background-color: #f8f9fa;">
                             <img src="${fileUrl}" class="img-fluid" style="max-height: 80px; object-fit: contain;" loading="lazy" alt="${file.name}">
                           </div>`
                : `<i class="${iconClass} display-4 mb-2"></i>`
            }
                    <h6 class="card-title text-truncate w-100 mb-0 small fw-bold" title="${file.name}" style="pointer-events: none;">${file.name}</h6>
                    <small class="text-muted mt-1" style="font-size: 0.7rem; pointer-events: none;">${formatBytes(file.size)}</small>
                </div>
            </div>
        `;
        explorer.appendChild(div);
    });

    // Store current data...
    window.currentData = data;
    updateBulkToolbar();
}

// Drag and Drop Logic
function handleDragStart(e, type, id) {
    e.dataTransfer.setData("type", type);
    e.dataTransfer.setData("id", id);
    // Optional: set visual effect
    e.dataTransfer.effectAllowed = "move";
}

function handleDragOver(e) {
    e.preventDefault(); // Necessary to allow dropping
    const card = e.currentTarget;
    card.classList.add('drag-over');
    e.dataTransfer.dropEffect = "move";
}

function handleDragLeave(e) {
    const card = e.currentTarget;
    card.classList.remove('drag-over');
}

async function handleDrop(e, targetFolderId) {
    e.preventDefault();
    const card = e.currentTarget;
    card.classList.remove('drag-over');

    const type = e.dataTransfer.getData("type");
    const id = e.dataTransfer.getData("id");

    if (!type || !id) {
        // If no specific type/id, check for files dropped from outside
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            console.log("Files dropped:", e.dataTransfer.files.length);
            // Set the target folder for these files
            window.targetUploadFolder = targetFolderId;
            handleFileUpload(e.dataTransfer.files);
        }
        return;
    }

    // Prevent moving folder into itself
    if (type === 'folder' && parseInt(id) === targetFolderId) return;

    try {
        const response = await fetch('/api/folders/move', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                item_id: parseInt(id),
                item_type: type,
                target_folder_id: targetFolderId
            })
        });

        if (response.ok) {
            // Refresh to show changes
            loadFolder(currentFolderId);
        } else {
            const err = await response.json();
            console.error("Move failed:", err);
            alert(`No se pudo mover: ${err.detail || "Error desconocido"}`);
        }
    } catch (error) {
        console.error("Error moving item:", error);
    }
}



function toggleSelect(type, id, checkbox) {
    if (type === 'folder') {
        if (checkbox.checked) selectedFolders.add(id);
        else selectedFolders.delete(id);
    } else {
        if (checkbox.checked) selectedFiles.add(id);
        else selectedFiles.delete(id);
    }
    updateBulkToolbar();
}

function updateBulkToolbar() {
    const total = selectedFolders.size + selectedFiles.size;
    const toolbar = document.getElementById('bulk-toolbar');
    const countEl = document.getElementById('selection-count');
    const normalActions = document.getElementById('bulk-actions-normal');
    const trashActions = document.getElementById('bulk-actions-trash');
    const checkAll = document.getElementById('selectAllCheckbox');

    if (total > 0) {
        toolbar.classList.remove('d-none');

        if (isTrashMode) {
            normalActions.classList.add('d-none');
            trashActions.classList.remove('d-none');
        } else {
            normalActions.classList.remove('d-none');
            trashActions.classList.add('d-none');
        }
    } else {
        toolbar.classList.add('d-none');
        if (checkAll) checkAll.checked = false;
    }
}

function toggleSelectAll() {
    const checkAll = document.getElementById('selectAllCheckbox');
    const checkboxes = document.querySelectorAll('#file-explorer .form-check-input');

    // Clear first
    selectedFolders.clear();
    selectedFiles.clear();

    if (checkAll.checked && window.currentData) {
        window.currentData.folders.forEach(f => selectedFolders.add(f.id));
        window.currentData.files.forEach(f => selectedFiles.add(f.id));

        // Update UI
        checkboxes.forEach(cb => cb.checked = true);
    } else {
        checkboxes.forEach(cb => cb.checked = false);
    }
    updateBulkToolbar();
}

// Bulk API Calls
async function bulkDelete() {
    if (!confirm(`¿Eliminar ${selectedFolders.size + selectedFiles.size} elementos seleccionados?`)) return;

    // Execute sequentially or parallel? Parallel is faster.
    const promises = [];
    selectedFolders.forEach(id => promises.push(fetch(`/api/folders/${id}`, {
        method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));
    selectedFiles.forEach(id => promises.push(fetch(`/api/ops/file/${id}`, {
        method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));

    await Promise.all(promises);
    selectedFolders.clear();
    selectedFiles.clear();
    loadFolder(currentFolderId);
}

async function bulkDeleteForever() {
    if (!confirm(`¿Eliminar DEFINITIVAMENTE ${selectedFolders.size + selectedFiles.size} elementos? NO se puede deshacer.`)) return;

    const promises = [];
    selectedFolders.forEach(id => promises.push(fetch(`/api/folders/${id}/forever`, {
        method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));
    selectedFiles.forEach(id => promises.push(fetch(`/api/ops/file/${id}/forever`, {
        method: 'DELETE', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));

    await Promise.all(promises);
    selectedFolders.clear();
    selectedFiles.clear();
    if (isTrashMode) loadTrash();
    else loadFolder(currentFolderId); // Should not happen
}

// Clipboard Logic
function addToClipboard(action, type, id) {
    clipboard = { action, type, id };
    updatePasteButton();

    // Optional: Visual feedback
    const msg = action === 'cut' ? 'Cortado (listo para mover)' : 'Copiado al portapapeles';
    // Bootstrap toast or simple alert? simpler for now
    // We can use the button visibility as feedback
}

function updatePasteButton() {
    const btn = document.getElementById('fab-paste-btn');
    if (!btn) return;

    if (clipboard.action && clipboard.id) {
        btn.classList.remove('d-none');
        btn.innerHTML = `<i class="bi bi-clipboard-data me-2"></i>Pegar ${clipboard.type === 'folder' ? 'Carpeta' : 'Archivo'}`;
    } else {
        btn.classList.add('d-none');
    }
}

async function pasteFromClipboard() {
    if (!clipboard.action || !clipboard.id) return;

    // Prevent paste into same folder if moving folder?
    // Backend handles circular check. Frontend can verify ID match.
    if (clipboard.type === 'folder' && clipboard.id === currentFolderId && clipboard.action === 'cut') {
        alert("No puedes mover una carpeta dentro de sí misma.");
        return;
    }

    const endpoint = clipboard.action === 'cut' ? '/api/folders/move' : '/api/folders/copy';

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                item_id: clipboard.id,
                item_type: clipboard.type,
                target_folder_id: currentFolderId // Paste implies current folder as target
            })
        });

        if (response.ok) {
            // Success
            loadFolder(currentFolderId);
            if (clipboard.action === 'cut') {
                clipboard = { action: null, type: null, id: null }; // Clear after cut
            }
            // Keep after copy? Yes, usually.
            updatePasteButton();
        } else {
            const err = await response.json();
            console.error("Paste failed:", err);
            const msg = typeof err.detail === 'object' ? JSON.stringify(err.detail) : (err.detail || JSON.stringify(err));
            alert(`Error al pegar: ${msg}`);
        }
    } catch (error) {
        console.error("Paste error", error);
        alert("Error de conexión al pegar");
    }
}

async function bulkRestore() {
    if (!confirm(`¿Restaurar ${selectedFolders.size + selectedFiles.size} elementos?`)) return;

    const promises = [];
    selectedFolders.forEach(id => promises.push(fetch(`/api/folders/${id}/restore`, {
        method: 'POST', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));
    selectedFiles.forEach(id => promises.push(fetch(`/api/ops/file/${id}/restore`, {
        method: 'POST', headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    })));

    await Promise.all(promises);
    selectedFolders.clear();
    selectedFiles.clear();
    if (isTrashMode) loadTrash();
    else loadFolder(currentFolderId);
}


function getFileIconClass(mime, name) {
    if (name && name.toLowerCase().endsWith('.pdf')) return 'bi bi-file-earmark-pdf text-danger';
    if (name && name.match(/\.(txt|md|log|json|xml|py|js|css|html)$/i)) return 'bi bi-file-earmark-text text-primary';
    if (name && name.match(/\.(zip|7z|rar|tar|gz)$/i)) return 'bi bi-file-earmark-zip text-warning';

    if (!mime) return 'bi bi-file-earmark text-secondary';
    if (mime.includes('image')) return 'bi bi-file-earmark-image text-success';
    if (mime.includes('pdf')) return 'bi bi-file-earmark-pdf text-danger';
    if (mime.includes('video')) return 'bi bi-file-earmark-play text-info';
    if (mime.includes('zip') || mime.includes('compressed')) return 'bi bi-file-earmark-zip text-warning';
    return 'bi bi-file-earmark-text text-secondary';
}

function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

async function createFolder() {
    const name = document.getElementById('newFolderName').value;
    if (!name.trim()) return;

    try {
        const res = await fetch('/api/folders/', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name: name, parent_folder_id: currentFolderId })
        });

        if (res.ok) {
            const modalEl = document.getElementById('folderModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();
            document.getElementById('newFolderName').value = '';
            loadFolder(currentFolderId);
        } else {
            alert('Error al crear carpeta');
        }
    } catch (e) {
        console.error(e);
    }
}

// --- Upload Queue System ---
let uploadQueue = [];
let isUploading = false;

function renderUploadWidget() {
    const container = document.getElementById('upload-widget-container');
    if (!container) return;

    if (uploadQueue.length === 0) {
        container.innerHTML = '';
        return;
    }

    const hasActive = uploadQueue.some(i => i.status === 'pending' || i.status === 'uploading');

    // Header
    let html = `
        <div class="card shadow-lg border-0" style="max-height: 400px; display: flex; flex-direction: column;">
            <div class="card-header bg-primary text-white d-flex justify-content-between align-items-center py-2">
                <div class="d-flex align-items-center gap-2">
                     <small class="fw-bold"><i class="bi bi-cloud-arrow-up me-2"></i>Subiendo (${uploadQueue.length})</small>
                     ${hasActive ? `<button class="btn btn-sm btn-outline-light text-white p-0 px-2" style="font-size: 0.7rem;" onclick="cancelAllUploads()">Cancelar Todo</button>` : ''}
                </div>
                <button class="btn btn-sm btn-link text-white p-0 text-decoration-none me-2" onclick="toggleWidget()">
                    <i class="bi bi-chevron-down" id="widget-toggle-icon"></i>
                </button>
                <button class="btn btn-sm btn-link text-white p-0 text-decoration-none" onclick="closeWidget()">
                    <i class="bi bi-x-lg"></i>
                </button>
            </div>
            <div class="list-group list-group-flush overflow-auto" style="flex: 1;" id="upload-list-body">
    `;

    uploadQueue.forEach((item, index) => {
        let statusIcon = '<div class="spinner-border spinner-border-sm text-primary" role="status"></div>';
        let statusClass = 'text-primary';

        if (item.status === 'done') {
            statusIcon = '<i class="bi bi-check-circle-fill text-success"></i>';
            statusClass = 'text-success';
        } else if (item.status === 'error') {
            statusIcon = '<i class="bi bi-exclamation-circle-fill text-danger"></i>';
            statusClass = 'text-danger';
        } else if (item.status === 'pending') {
            statusIcon = '<i class="bi bi-hourglass text-muted"></i>';
            statusClass = 'text-muted';
        }

        html += `
            <div class="list-group-item px-3 py-2">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <div class="text-truncate small fw-bold" style="max-width: 60%;" title="${item.file.name}">${item.file.name}</div>
                    <div class="d-flex align-items-center gap-2 flex-shrink-0">
                        ${statusIcon}
                        ${item.status !== 'done' && item.status !== 'cancelled' && item.status !== 'error' ?
                `<button class="btn btn-sm btn-link text-danger p-0 ms-2" onclick="cancelUpload(${index})"><i class="bi bi-x-circle-fill"></i></button>` : ''}
                    </div>
                </div>
                <div class="progress" style="height: 4px;">
                    <div class="progress-bar ${item.status === 'error' ? 'bg-danger' : 'bg-primary'}" role="progressbar" style="width: ${item.progress}%"></div>
                </div>
                <div class="d-flex justify-content-between mt-1" style="font-size: 0.7rem;">
                    <span class="text-muted">${formatBytes(item.file.size)}</span>
                    <span class="${statusClass}">${item.status === 'uploading' ? item.progress + '%' : (item.status === 'done' ? 'Completado' : (item.status === 'error' ? 'Error' : (item.status === 'cancelled' ? 'Cancelado' : 'Pendiente')))}</span>
                </div>
            </div>
        `;
    });

    html += `
            </div>
        </div>
    `;
    container.innerHTML = html;
}

function toggleWidget() {
    const body = document.getElementById('upload-list-body');
    const icon = document.getElementById('widget-toggle-icon');
    if (body) {
        body.classList.toggle('d-none');
        if (icon) {
            if (body.classList.contains('d-none')) {
                icon.classList.remove('bi-chevron-down');
                icon.classList.add('bi-chevron-up');
            } else {
                icon.classList.remove('bi-chevron-up');
                icon.classList.add('bi-chevron-down');
            }
        }
    }
}

function closeWidget() {
    // Filter queue to keep only pending or uploading items
    uploadQueue = uploadQueue.filter(i => i.status === 'pending' || i.status === 'uploading');

    // If no active uploads, this makes queue empty -> widget disappears
    // If active uploads, they remain. We could also just minimize.
    if (uploadQueue.length > 0) {
        // If still active items, just minimize
        const body = document.getElementById('upload-list-body');
        if (body && !body.classList.contains('d-none')) {
            toggleWidget();
        }
    }

    renderUploadWidget();
}

async function processQueue() {
    if (isUploading || uploadQueue.length === 0) return;

    // Find next pending
    const index = uploadQueue.findIndex(i => i.status === 'pending');
    if (index === -1) return; // All done

    isUploading = true;
    const item = uploadQueue[index];
    item.status = 'uploading';
    item.progress = 0;
    renderUploadWidget();

    try {
        await uploadFileChunked(item, index);
        item.status = 'done';
        item.progress = 100;
        loadFolder(currentFolderId); // Refresh view after each success
    } catch (e) {
        console.error(e);
        item.status = 'error';
    } finally {
        isUploading = false;
        renderUploadWidget();
        processQueue(); // Loop
    }
}

function cancelUpload(index) {
    if (index >= uploadQueue.length) return;
    const item = uploadQueue[index];

    if (item.status === 'uploading' && item.abortController) {
        item.abortController.abort(); // Correctly abort fetch
    }

    // Mark as cancelled
    if (item.status !== 'done') {
        item.status = 'cancelled';
        item.progress = 0;
    }

    // If we cancelled the current uploading item, processQueue needs to pick up next
    if (isUploading && uploadQueue.findIndex(i => i.status === 'uploading') === -1) {
        isUploading = false;
        processQueue();
    }

    renderUploadWidget();
}

function cancelAllUploads() {
    let wasUploading = isUploading;

    uploadQueue.forEach(item => {
        if (item.status === 'pending' || item.status === 'uploading') {
            if (item.status === 'uploading' && item.abortController) {
                item.abortController.abort();
            }
            item.status = 'cancelled';
        }
    });

    isUploading = false;
    renderUploadWidget();
    // No need to call processQueue as nothing is pending
}


async function uploadFileChunked(item, queueIndex) {
    const file = item.file;
    const targetId = item.targetId;

    const token = localStorage.getItem('token');
    const headers = {};
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    // 1. Get Unique Filename
    try {
        const formCheck = new FormData();
        formCheck.append('filename', file.name);
        if (targetId) formCheck.append('folder_id', targetId);

        const checkRes = await fetch('/api/ops/check-name', {
            method: 'POST',
            body: formCheck,
            headers: headers
        });
        if (checkRes.ok) {
            const checkData = await checkRes.json();
            item.validName = checkData.valid_name;
            // Update UI title if changed? Optional but helpful.
            if (item.validName !== file.name) {
                // We could update the UI here by finding the element or forcing re-render.
                // For now, let's trust the process.
            }
        } else {
            item.validName = file.name;
        }
    } catch (e) {
        console.warn("Check name failed, using original", e);
        item.validName = file.name;
    }

    const CHUNK_SIZE = 1024 * 1024; // 1MB
    let start = 0;
    const total = file.size;

    // Version/Quota check skipped for brevity in queue, assuming pre-check or backend error handling

    while (start < total) {
        const end = Math.min(start + CHUNK_SIZE, total);
        const chunk = file.slice(start, end);
        const formData = new FormData();
        formData.append("chunk", chunk);
        formData.append("filename", item.validName); // Use validated name
        formData.append("offset", start);
        formData.append("is_last", end === total ? "1" : "0");
        formData.append("total_size", total);
        if (targetId !== null) formData.append("folder_id", targetId);

        try {
            const controller = new AbortController();
            item.abortController = controller;

            const res = await fetch("/api/ops/upload/chunk", {
                method: "POST",
                body: formData,
                signal: controller.signal,
                headers: headers
            });

            if (!res.ok) throw new Error("Upload failed");
        } catch (e) {
            if (e.name === 'AbortError') {
                // Clean cancellation
                throw new Error("Cancelled");
            }
            throw e;
        }


        start = end;

        // Update Progress
        const percent = Math.round((start / total) * 100);
        uploadQueue[queueIndex].progress = percent;
        renderUploadWidget(); // Real-time update
    }
}

function triggerUpload() {
    document.getElementById('hiddenFileInput').click();
}

async function handleFileUpload(inputOrFiles) {
    let files = [];

    if (inputOrFiles instanceof File) {
        files = [inputOrFiles];
    } else if (inputOrFiles instanceof FileList) {
        files = Array.from(inputOrFiles);
    } else if (inputOrFiles.files) {
        files = Array.from(inputOrFiles.files);
    }

    if (files.length === 0) return;

    // Determine target
    let targetId = currentFolderId;
    if (window.targetUploadFolder !== undefined) {
        targetId = window.targetUploadFolder;
        window.targetUploadFolder = undefined;
    }

    // Add to Queue
    files.forEach(f => {
        uploadQueue.push({
            file: f,
            targetId: targetId,
            status: 'pending', // pending, uploading, done, error
            progress: 0
        });
    });

    renderUploadWidget();
    processQueue();

    // Clear input if needed
    if (inputOrFiles instanceof Element && inputOrFiles.tagName === 'INPUT') {
        inputOrFiles.value = '';
    }
}


// Actions
async function deleteFolder(id, name) {
    if (!confirm(`¿Estás seguro de eliminar la carpeta "${name}"?`)) return;

    try {
        const res = await fetch(`/api/folders/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            loadFolder(currentFolderId);
        } else {
            alert('Error eliminando carpeta');
        }
    } catch (e) {
        console.error(e);
        alert('Error conectando al servidor');
    }
}

async function deleteFile(id, name) {
    if (!confirm(`¿Estás seguro de eliminar el archivo "${name}"?`)) return;

    try {
        const res = await fetch(`/api/ops/file/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
            loadFolder(currentFolderId);
        } else {
            const err = await res.text();
            console.error(err);
            alert(`Error eliminando archivo: ${res.status} - ${err}`);
        }
    } catch (e) {
        console.error(e);
        alert('Error conectando al servidor');
    }
}

function showProperties(type, id) {
    if (!window.currentData) return;

    let item = null;
    if (type === 'folder') {
        item = window.currentData.folders.find(f => f.id === id);
    } else {
        item = window.currentData.files.find(f => f.id === id);
    }

    if (!item) return;

    const body = document.getElementById('propertiesBody');
    const modal = new bootstrap.Modal(document.getElementById('propertiesModal'));

    const date = new Date(item.created_at || item.uploaded_at).toLocaleString();
    const size = item.size ? formatBytes(item.size) : (type === 'folder' ? '-' : '0 B');
    const ext = type === 'file' ? (item.name.includes('.') ? item.name.split('.').pop().toUpperCase() : 'ARCHIVO') : 'CARPETA';
    const mime = item.content_type || 'N/A';

    let html = `
        <div class="list-group list-group-flush text-start">
            <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">Nombre</span>
                <span class="fw-bold text-truncate" style="max-width: 200px;" title="${item.name}">${item.name}</span>
            </div>
             <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">Tipo</span>
                <span class="badge bg-secondary rounded-pill">${ext}</span>
            </div>
             <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">MIME Type</span>
                <span class="font-monospace small">${mime}</span>
            </div>
             <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">Tamaño</span>
                <span class="fw-bold">${size}</span>
            </div>
             <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">Fecha</span>
                <span>${date}</span>
            </div>
             <div class="list-group-item d-flex justify-content-between align-items-center bg-transparent">
                <span class="text-muted small">ID Sistema</span>
                <span class="font-monospace text-muted small">#${id}</span>
            </div>
        </div>
    `;

    body.innerHTML = html;
    modal.show();
}

function attachDoc(id) {
    // Set global target for upload logic
    window.targetUploadFolder = id;
    document.getElementById('hiddenFileInput').click();
}

// Viewer
// Viewer
function viewFile(id, mime, name) {
    const modalEl = document.getElementById('fileViewerModal');
    const modal = new bootstrap.Modal(modalEl);
    const titleEl = document.getElementById('fileViewerTitle');
    const bodyEl = document.getElementById('fileViewerBody');
    const downloadEl = document.getElementById('downloadLink');

    titleEl.textContent = name;
    bodyEl.innerHTML = '<div class="spinner-border text-light" role="status"></div>';

    const token = localStorage.getItem('token');
    const fileUrl = `/api/ops/file/${id}/content?token=${token}`;
    downloadEl.href = fileUrl;

    modal.show();

    // Robust detection using both mime and name
    const isPdf = (mime && mime.includes('pdf')) || name.toLowerCase().endsWith('.pdf');
    const isImage = (mime && mime.includes('image')) || name.match(/\.(jpg|jpeg|png|gif|webp)$/i);
    const isText = (mime && (mime.includes('text') || mime.includes('json') || mime.includes('xml'))) || name.match(/\.(txt|json|xml|log|md|py|js|css|html)$/i);
    const isVideo = (mime && mime.includes('video')) || name.match(/\.(mp4|webm|ogg|mov)$/i);

    if (isImage) {
        // Center image perfectly in fullscreen modal
        bodyEl.innerHTML = `<img src="${fileUrl}" class="img-fluid shadow-lg rounded" style="max-height: 90vh; max-width: 90vw; object-fit: contain;">`;
    } else if (isVideo) {
        // Fix: If DB has generic MIME, browser won't play. Force correct MIME based on extension.
        let videoType = mime;
        if (!videoType || !videoType.includes('video')) {
            if (name.toLowerCase().endsWith('.mp4')) videoType = 'video/mp4';
            else if (name.toLowerCase().endsWith('.webm')) videoType = 'video/webm';
            else if (name.toLowerCase().endsWith('.mov')) videoType = 'video/quicktime';
            else if (name.toLowerCase().endsWith('.mkv')) videoType = 'video/x-matroska';
            else videoType = 'video/mp4'; // Fallback
        }

        bodyEl.innerHTML = `
            <div class="d-flex justify-content-center align-items-center bg-black" style="min-height: 60vh;">
                <video controls autoplay style="max-width: 100%; max-height: 80vh;">
                    <source src="${fileUrl}" type="${videoType}">
                    Tu navegador no soporta la reproducción de video.
                </video>
            </div>
        `;
    } else if (isPdf) {
        bodyEl.innerHTML = `<iframe src="${fileUrl}" width="100%" height="100%" style="border:none; height: 100vh;"></iframe>`;
    } else if (isText) {
        // Default text/code viewer
        fetch(fileUrl)
            .then(res => res.text())
            .then(text => {
                bodyEl.innerHTML = `<pre class="bg-dark text-light p-4 w-100 h-100 m-0 overflow-auto" style="min-height: 100vh;"><code>${text.replace(/</g, '&lt;')}</code></pre>`;
            })
            .catch(e => {
                bodyEl.innerHTML = `<div class="alert alert-danger m-5">Error leyendo archivo: ${e.message}</div>`;
            });
    } else {
        bodyEl.innerHTML = `
            <div class="text-center text-white">
                <i class="bi bi-file-earmark-code display-1"></i>
                <p class="mt-3">Vista previa no disponible.</p>
                <a href="${fileUrl}" class="btn btn-light" download>Descargar Archivo</a>
            </div>`;
    }
}

function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// Trash Actions
async function restoreFolder(id) {
    if (!confirm('¿Restaurar carpeta?')) return;
    try {
        const res = await fetch(`/api/folders/${id}/restore`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadTrash();
    } catch (e) { console.error(e); }
}

async function deleteFolderForever(id, name) {
    if (!confirm(`¿Eliminar DEFINITIVAMENTE la carpeta "${name}"? Esta acción no se puede deshacer.`)) return;
    try {
        const res = await fetch(`/api/folders/${id}/forever`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadTrash();
    } catch (e) { console.error(e); }
}

async function restoreFile(id) {
    if (!confirm('¿Restaurar archivo?')) return;
    try {
        const res = await fetch(`/api/ops/file/${id}/restore`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadTrash();
    } catch (e) { console.error(e); }
}

async function deleteFileForever(id, name) {
    if (!confirm(`¿Eliminar DEFINITIVAMENTE el archivo "${name}"? Esta acción no se puede deshacer.`)) return;
    try {
        const res = await fetch(`/api/ops/file/${id}/forever`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) loadTrash();
    } catch (e) { console.error(e); }
}

// --- Search & Featured ---
async function toggleStar(type, id, event) {
    if (event) event.stopPropagation();
    try {
        const res = await fetch('/api/folders/star', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ item_id: id, item_type: type })
        });
        if (res.ok) {
            // Optimistic update would be better, but reload is safe
            if (currentFolderId === null && document.getElementById('searchInput').value.length > 0) {
                // If searching, reload search
                searchItems();
            } else if (currentFolderId === null && window.showingStarred) {
                loadStarred();
            } else {
                loadFolder(currentFolderId);
            }
        }
    } catch (e) { console.error(e); }
}



async function searchItems() {
    const query = document.getElementById('searchInput').value.trim();
    if (!query) return loadFolder(null);

    isTrashMode = false;
    currentFolderId = null;
    window.showingStarred = false;

    const explorer = document.getElementById('file-explorer');
    const breadcrumbList = document.getElementById('breadcrumb-list');

    explorer.innerHTML = '<div class="col-12 text-center py-5 text-muted"><div class="spinner-border text-primary" role="status"></div><p class="mt-2">Buscando...</p></div>';

    try {
        const response = await fetch(`/api/folders/search?q=${encodeURIComponent(query)}`, {
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        });
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Error searching");
        }
        const data = await response.json();
        renderExplorer(data, explorer, breadcrumbList);
    } catch (e) {
        console.error(e);
        explorer.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
    }
}

// --- Global Drag and Drop for Uploads ---
const dropZone = document.getElementById('drop-zone-overlay');
let dragCounter = 0;

window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    if (e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
        dragCounter++;
        if (dropZone) dropZone.classList.remove('d-none');
    }
});

window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter === 0 && dropZone) {
        dropZone.classList.add('d-none');
    }
});

window.addEventListener('dragover', (e) => {
    e.preventDefault();
    // distinct visual or just keep overlay
});

window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    if (dropZone) dropZone.classList.add('d-none');

    // Only handle if files are dropped
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        console.log("Global drop detected:", e.dataTransfer.files.length, "files");
        // Ensure we are in a valid upload view (not trash)
        if (isTrashMode) {
            alert("No puedes subir archivos a la papelera.");
            return;
        }

        // Reset target so it uploads to current folder
        window.targetUploadFolder = undefined;
        handleFileUpload(e.dataTransfer.files);
    }
});

