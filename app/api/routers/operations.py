from fastapi import APIRouter, File, UploadFile, Form
from fastapi.responses import JSONResponse, FileResponse
from app.services.file_manager_service import FileManagerService
import os
import shutil
import logging
import traceback

router = APIRouter(prefix="/api/ops", tags=["operations"])
logger = logging.getLogger(__name__)

CARPETA_SUBIDAS = "archivos_subidos"
os.makedirs(CARPETA_SUBIDAS, exist_ok=True)

from app.api.deps import get_current_user
from fastapi import Depends

# Protect entire router logic? Or individually? 
# Usually better individually if some are public, but here all seem private.
# But we will add to each function signature as requested.

@router.post("/check-name")
def check_name_availability(
    filename: str = Form(...),
    folder_id: str = Form(None),
    user: str = Depends(get_current_user)
):
    try:
        service = FileManagerService()
        f_id_int = int(folder_id) if folder_id and folder_id != 'null' else None
        
        valid_name = service.get_available_filename(filename, f_id_int)
        return {"valid_name": valid_name}
    except Exception as e:
        logger.exception("Error checking name")
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.get("/version")
def get_version():
    from app.core.config import settings
    return {"version": settings.API_VERSION}

@router.post("/upload/chunk")
def upload_chunk(
    chunk: UploadFile = File(...), 
    filename: str = Form(...), 
    offset: int = Form(...),
    is_last: int = Form(0),
    folder_id: str = Form(None),
    total_size: int = Form(None),
    user: str = Depends(get_current_user)
):
    try:
        from app.core.config import settings
        
        # Enforce quota check on start
        if offset == 0 and total_size:
            service = FileManagerService()
            current_usage = service.get_total_usage()
            
            if current_usage + total_size > settings.STORAGE_LIMIT_BYTES:
                return JSONResponse(status_code=413, content={"error": "Storage limit exceeded"})

        file_path = f"{CARPETA_SUBIDAS}/{filename}"
        temp_path = f"{file_path}.part"
        mode = 'wb' if offset == 0 else 'ab'
        
        with open(temp_path, mode) as f:
            shutil.copyfileobj(chunk.file, f)

        if int(is_last):
            if os.path.exists(file_path):
                os.remove(file_path)
            os.replace(temp_path, file_path)
            
            service = FileManagerService()
            # Handle folder_id string "null" or empty
            f_id_int = int(folder_id) if folder_id and folder_id != 'null' else None
            # Hardcoded admin for now to restore functionality
            # Guess correct mime type from filename
            import mimetypes
            guessed_type, _ = mimetypes.guess_type(filename)
            final_content_type = guessed_type if guessed_type else chunk.content_type

            service.save_file_metadata(filename, file_path, os.path.getsize(file_path), final_content_type, f_id_int, "admin")

        return {"status": "chunk_received", "offset": offset}
    except Exception as e:
        logger.exception("Error upload")
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})
    finally:
        chunk.file.close()

@router.delete("/file/{file_id}")
def delete_file(file_id: int, user: str = Depends(get_current_user)):
    try:
        logger.info(f"Deleting file {file_id}")
        service = FileManagerService()
        service.delete_file(file_id)
        return JSONResponse(status_code=200, content={"message": "Deleted"})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.post("/file/{file_id}/restore")
def restore_file(file_id: int, user: str = Depends(get_current_user)):
    try:
        service = FileManagerService()
        service.restore_file(file_id)
        return JSONResponse(status_code=200, content={"message": "Restored"})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.delete("/file/{file_id}/forever")
def delete_file_forever(file_id: int, user: str = Depends(get_current_user)):
    try:
        service = FileManagerService()
        service.delete_file_forever(file_id)
        return JSONResponse(status_code=200, content={"message": "Deleted forever"})
    except Exception as e:
        traceback.print_exc()
        return JSONResponse(status_code=500, content={"error": str(e)})

@router.get("/file/{file_id}/content")
def get_file_content(file_id: int, user: str = Depends(get_current_user)):
    service = FileManagerService()
    file_meta = service.get_file_metadata(file_id)
    
    if not file_meta or not os.path.exists(file_meta['path']):
        return JSONResponse(status_code=404, content={"error": "File not found"})
        
    import mimetypes
    
    # Determine mime type from filename if possible, to correct any upload errors
    mime_type, _ = mimetypes.guess_type(file_meta['name'])
    
    # Fallback/Override for common video types if system registry is minimal
    lower_name = file_meta['name'].lower()
    if lower_name.endswith('.mp4'):
        mime_type = "video/mp4"
    elif lower_name.endswith('.webm'):
        mime_type = "video/webm"
    elif lower_name.endswith('.mov'):
        mime_type = "video/quicktime"
    elif lower_name.endswith('.mkv'):
        mime_type = "video/x-matroska"
        
    if not mime_type:
        mime_type = file_meta['content_type'] or "application/octet-stream"

    return FileResponse(
        file_meta['path'], 
        media_type=mime_type, 
        filename=file_meta['name'],
        content_disposition_type="inline"
    )
