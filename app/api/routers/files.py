import os
import shutil
import time
import logging
from fastapi import APIRouter, File, UploadFile, Form
from fastapi.responses import JSONResponse, FileResponse
from app.services.file_manager_service import FileManagerService

# Reuse the same logger config or import from core
logger = logging.getLogger(__name__)


router = APIRouter(prefix="/api/storage", tags=["storage"])

CARPETA_SUBIDAS = "archivos_subidos"
os.makedirs(CARPETA_SUBIDAS, exist_ok=True)

@router.post("/subir_chunk/")
async def upload_chunk(
    chunk: UploadFile = File(...), 
    filename: str = Form(...), 
    offset: int = Form(...),
    is_last: int = Form(0),
    folder_id: str = Form(None)
):
    try:
        file_path = f"{CARPETA_SUBIDAS}/{filename}"
        temp_path = f"{file_path}.part"
        mode = 'wb' if offset == 0 else 'ab'
        logger.info(f"Receiving chunk for %s offset=%s is_last=%s", filename, offset, is_last)
        
        with open(temp_path, mode) as f:
            shutil.copyfileobj(chunk.file, f)

        if int(is_last):
            if os.path.exists(file_path):
                os.remove(file_path)
            os.replace(temp_path, file_path)
            service = FileManagerService()
            f_id_int = int(folder_id) if folder_id and folder_id != 'null' else None
            service.save_file_metadata(filename, file_path, os.path.getsize(file_path), chunk.content_type, f_id_int, "admin")

        return {"status": "chunk_received", "offset": offset}
    except Exception as e:
        logger.exception("Error upload")
        print(f"UPLOAD ERROR: {e}") # Print to console for immediate visibility
        import traceback
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.get("/test")
async def test_endpoint():
    return {"status": "storage router working"}

@router.delete("/{file_id}")
async def delete_file(file_id: int):
    try:
        logger.info(f"Deleting file {file_id}")
        service = FileManagerService()
        service.delete_file(file_id)
        return JSONResponse(status_code=200, content={"message": "Deleted"})
    except Exception as e:
        import traceback
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.get("/{file_id}/content")
async def get_file_content(file_id: int):
    service = FileManagerService()
    file_meta = service.get_file_metadata(file_id)
    
    if not file_meta or not os.path.exists(file_meta['path']):
        return JSONResponse(status_code=404, content={"error": "File not found"})
        
    return FileResponse(
        file_meta['path'], 
        media_type=file_meta['content_type'], 
        filename=file_meta['name'],
        content_disposition_type="inline"
    )
