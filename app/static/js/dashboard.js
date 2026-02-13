let currentFolderId = null;

async function loadFolder(folderId) {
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
        renderExplorer(data, explorer, breadcrumbList);
    } catch (error) {
        console.error(error);
        explorer.innerHTML = `<div class="alert alert-danger w-100">Error cargando contenido: ${error.message}</div>`;
    }
}

function renderExplorer(data, explorer, breadcrumbList) {
    explorer.innerHTML = '';

    // 1. Breadcrumbs
    let breadHtml = `<li class="breadcrumb-item"><a href="#" onclick="loadFolder(null)" class="text-decoration-none">Mi Unidad</a></li>`;
    data.breadcrumbs.forEach(b => {
        breadHtml += `<li class="breadcrumb-item"><a href="#" onclick="loadFolder(${b.id})" class="text-decoration-none">${b.name}</a></li>`;
    });
    breadcrumbList.innerHTML = breadHtml;

    // 2. Empty State
    if (data.folders.length === 0 && data.files.length === 0) {
        explorer.innerHTML = `
            <div class="col-12 py-5 text-center text-muted">
                <i class="bi bi-folder2-open display-1 text-secondary opacity-25"></i>
                <p class="mt-3">Esta carpeta está vacía</p>
            </div>`;
        return;
    }

    // 3. Render Folders
    data.folders.forEach(folder => {
        const div = document.createElement('div');
        div.className = 'col';
        div.innerHTML = `
            <div class="card h-100 shadow-sm border-0 file-item folder-card position-relative">
                <!-- Dropdown Menu -->
                <div class="dropdown position-absolute top-0 end-0 m-2 z-2" onclick="event.stopPropagation()">
                    <button class="btn btn-sm btn-light rounded-circle shadow-sm p-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
                        <i class="bi bi-three-dots-vertical text-secondary"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end shadow-lg border-0">
                        <li><h6 class="dropdown-header">Acciones</h6></li>
                        <li><a class="dropdown-item" href="#" onclick="attachDoc(${folder.folder_id})"><i class="bi bi-paperclip me-2 text-primary"></i>Asociar Documento</a></li>
                        <li><hr class="dropdown-divider"></li>
                        <li><a class="dropdown-item text-danger" href="#" onclick="deleteFolder(${folder.folder_id}, '${folder.name}')"><i class="bi bi-trash me-2"></i>Eliminar</a></li>
                    </ul>
                </div>
                
                <div class="card-body text-center d-flex flex-column align-items-center justify-content-center p-3 z-1" onclick="loadFolder(${folder.folder_id})">
                    <i class="bi bi-folder-fill text-warning display-4 mb-2"></i>
                    <h6 class="card-title text-truncate w-100 mb-0 small fw-bold">${folder.name}</h6>
                    <small class="text-muted mt-1" style="font-size: 0.7rem;">${new Date(folder.created_at).toLocaleDateString()}</small>
                </div>
            </div>
        `;
        explorer.appendChild(div);
    });

    // 4. Render Files
    data.files.forEach(file => {
        const div = document.createElement('div');
        const iconClass = getFileIconClass(file.content_type);

        // Logic for View button (PDF only as requested)
        const isPdf = file.content_type && file.content_type.toLowerCase().includes('pdf');
        let viewActionHtml = '';
        if (isPdf) {
            viewActionHtml = `<li><a class="dropdown-item" href="#" onclick="viewFile(${file.file_id}, '${file.content_type}', '${file.name}')"><i class="bi bi-eye me-2 text-primary"></i>Ver</a></li>
                              <li><hr class="dropdown-divider"></li>`;
        } // For non-PDFs, we just skip adding the View option

        div.className = 'col';
        div.innerHTML = `
            <div class="card h-100 shadow-sm border-0 file-item file-card position-relative">
                <!-- Dropdown -->
                <div class="dropdown position-absolute top-0 end-0 m-2 z-2" onclick="event.stopPropagation()">
                    <button class="btn btn-sm btn-light rounded-circle shadow-sm p-1" type="button" data-bs-toggle="dropdown" aria-expanded="false" style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
                        <i class="bi bi-three-dots-vertical text-secondary"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end shadow-lg border-0">
                         <!-- File Actions -->
                        ${viewActionHtml}
                        <li><a class="dropdown-item text-danger" href="#" onclick="deleteFile(${file.file_id}, '${file.name}')"><i class="bi bi-trash me-2"></i>Eliminar</a></li>
                    </ul>
                </div>

                <div class="card-body text-center d-flex flex-column align-items-center justify-content-center p-3 z-1">
                    <i class="${iconClass} display-4 mb-2"></i>
                    <h6 class="card-title text-truncate w-100 mb-0 small fw-bold" title="${file.name}">${file.name}</h6>
                    <small class="text-muted mt-1" style="font-size: 0.7rem;">${formatBytes(file.size)}</small>
                </div>
            </div>
        `;
        explorer.appendChild(div);
    });
}


function getFileIconClass(mime) {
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
            const modalEl = document.getElementById('newFolderModal');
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

function triggerUpload() {
    document.getElementById('hiddenFileInput').click();
}

async function handleFileUpload(input) {
    const file = input.files[0];
    if (!file) return;

    let targetId = currentFolderId;
    if (window.targetUploadFolder !== undefined) {
        targetId = window.targetUploadFolder;
        window.targetUploadFolder = undefined;
    }

    const startBtn = document.getElementById('btn-upload'); // Ideally this exists or we use a global indicator
    // Since the button ID might differ or be inside specific context, we'll just check if it exists
    if (startBtn) startBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Subiendo...';

    // Simple toast or alert better?
    // Let's use a simple approach: disable interaction

    try {
        const CHUNK_SIZE = 1024 * 1024; // 1MB
        let start = 0;
        const total = file.size;

        while (start < total) {
            const end = Math.min(start + CHUNK_SIZE, total);
            const chunk = file.slice(start, end);
            const formData = new FormData();
            formData.append("chunk", chunk);
            formData.append("filename", file.name);
            formData.append("offset", start);
            formData.append("is_last", end === total ? "1" : "0");
            if (targetId !== null) {
                formData.append("folder_id", targetId);
            }

            const res = await fetch("/api/storage/subir_chunk/", { method: "POST", body: formData });

            if (!res.ok) throw new Error("Upload failed");
            start = end;
        }

        if (startBtn) startBtn.innerHTML = 'Subir Archivo';
        loadFolder(currentFolderId);

    } catch (e) {
        console.error(e);
        alert("Error subiendo archivo");
        if (startBtn) startBtn.innerHTML = 'Subir Archivo';
    } finally {
        input.value = '';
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
        const res = await fetch(`/api/storage/${id}`, {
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

function attachDoc(id) {
    // Set global target for upload logic
    window.targetUploadFolder = id;
    document.getElementById('hiddenFileInput').click();
}

// Viewer
function viewFile(id, mime, name) {
    const modalEl = document.getElementById('fileViewerModal');
    const modal = new bootstrap.Modal(modalEl);
    const titleEl = document.getElementById('fileViewerTitle');
    const bodyEl = document.getElementById('fileViewerBody');
    const downloadEl = document.getElementById('downloadLink');

    titleEl.textContent = name;
    bodyEl.innerHTML = '<div class="spinner-border text-light" role="status"></div>';

    const fileUrl = `/api/storage/${id}/content`;
    downloadEl.href = fileUrl; // For explicit download button

    modal.show();

    if (mime.includes('image')) {
        bodyEl.innerHTML = `<img src="${fileUrl}" class="img-fluid" style="max-height: 100%; max-width: 100%; object-fit: contain;">`;
    } else if (mime.includes('pdf')) {
        bodyEl.innerHTML = `<iframe src="${fileUrl}" width="100%" height="100%" style="border:none;"></iframe>`;
    } else if (mime.includes('text') || mime.includes('json') || mime.includes('xml')) {
        fetch(fileUrl)
            .then(r => r.text())
            .then(text => {
                bodyEl.innerHTML = `<pre class="bg-light p-3 m-0 w-100 h-100 overflow-auto" style="white-space: pre-wrap;"><code>${escapeHtml(text)}</code></pre>`;
            })
            .catch(e => {
                bodyEl.innerHTML = `<div class="text-white">Error cargando texto</div>`;
            });
    } else {
        bodyEl.innerHTML = `
            <div class="text-center text-white">
                <i class="bi bi-file-earmark-text display-1"></i>
                <p class="mt-3">Este archivo no tiene vista previa disponible.</p>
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
