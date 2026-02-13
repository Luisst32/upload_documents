const CHUNK_SIZE = 1 * 1024 * 1024; // 1MB

async function uploadFileChunks() {
    const fileInput = document.getElementById('fileInput');
    const file = fileInput.files[0];
    const btn = document.getElementById('btnSubir');
    const progressBar = document.getElementById('progress-bar');
    const progressWrapper = document.getElementById('progress-wrapper');
    const progressText = document.getElementById('progress-text');
    const status = document.getElementById('status');

    if (!file) { alert("Selecciona un archivo."); return; }

    // Init UI
    progressWrapper.style.display = 'block';
    btn.disabled = true;
    status.innerText = "Preparando subida...";
    status.className = 'status-message';
    progressBar.style.width = '0%';

    let start = 0;
    const total = file.size;
    const filename = file.name;

    try {
        while (start < total) {
            const end = Math.min(start + CHUNK_SIZE, total);
            const chunk = file.slice(start, end);

            const formData = new FormData();
            formData.append("chunk", chunk);
            formData.append("filename", filename);
            formData.append("offset", start);
            formData.append("is_last", end === total ? "1" : "0");

            const response = await fetch("/subir_chunk/", {
                method: "POST",
                body: formData
            });

            if (!response.ok) throw new Error("Error en la subida");

            start = end;
            const percent = Math.round((start / total) * 100);
            progressBar.style.width = percent + '%';
            progressText.innerText = percent + '%';
            status.innerText = "Subiendo... " + percent + "%";
        }

        status.innerText = "✅ ¡Subida Completa!";
        status.className = 'message success';
        progressText.innerText = "100%";

    } catch (error) {
        console.error(error);
        status.innerText = "❌ Error: " + error.message;
        status.className = 'message error';
        progressBar.style.backgroundColor = 'red';
    } finally {
        btn.disabled = false;
    }
}
