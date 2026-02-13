import traceback
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from app.services.file_manager_service import FileManagerService
from app.domain.schemas import FolderContents, FolderCreate, FolderResponse
from app.core.config import settings
from fastapi.security import OAuth2PasswordBearer
from fastapi.encoders import jsonable_encoder
from jose import JWTError, jwt
from pydantic import BaseModel

router = APIRouter(prefix="/api/folders", tags=["folders"])

from app.api.deps import get_current_user
# Removed local get_current_user definition

# 1. SIMPLEST POSSIBLE TRASH ROUTE - SECURED
@router.get("/recycle-bin")
async def get_trash(user: str = Depends(get_current_user)):
    print("!!! HIT MINIMAL RECYCLE BIN !!!")
    service = FileManagerService()
    # Mock return to avoid DB issues
    # service.get_trash() fetches from DB
    return service.get_trash()

# 2. RESTORE
@router.post("/{folder_id}/restore")
async def restore_folder(folder_id: int, user: str = Depends(get_current_user)): # Restored auth
    service = FileManagerService()
    service.restore_folder(folder_id)
    return {"message": "Restored"}

# 3. DELETE FOREVER
@router.delete("/{folder_id}/forever")
async def delete_folder_forever(folder_id: int, user: str = Depends(get_current_user)): # Restored auth
    service = FileManagerService()
    service.delete_folder_forever(folder_id)
    return {"message": "Deleted forever"}

# 4. SEARCH & STARRED (Must be before dynamic routes)
@router.get("/starred", response_model=FolderContents)
async def get_starred_contents(user: str = Depends(get_current_user)):
    service = FileManagerService()
    return service.get_starred()

@router.get("/{folder_id}/details")
async def get_folder_details(folder_id: int, user: str = Depends(get_current_user)):
    print(f"DEBUG: Getting details for folder {folder_id}")
    service = FileManagerService()
    details = service.get_folder_details(folder_id)
    if not details:
        raise HTTPException(status_code=404, detail="Folder not found")
    return details

@router.get("/search", response_model=FolderContents)
async def search_contents(q: str, user: str = Depends(get_current_user)):
    try:
        service = FileManagerService()
        return service.search(q)
    except Exception as e:
        import traceback
        with open("search_debug.log", "w") as f:
            f.write(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Search Error: {str(e)}")

# 4. ROOT
@router.get("/", response_model=FolderContents)
async def get_root_contents(user: str = Depends(get_current_user)):
    service = FileManagerService()
    return service.get_contents(None)

# 5. CREATE
@router.post("/")
async def create_folder(folder: FolderCreate, user: str = Depends(get_current_user)):
    service = FileManagerService()
    return service.create_new_folder(folder, user)

# 6. DYNAMIC FOLDER - STRICTLY LAST
@router.get("/{folder_id}", response_model=FolderContents)
async def get_folder_contents(folder_id: int, user: str = Depends(get_current_user)):
    service = FileManagerService()
    return service.get_contents(folder_id)

@router.delete("/{folder_id}")
async def delete_folder(folder_id: int, user: str = Depends(get_current_user)):
    service = FileManagerService()
    service.delete_folder(folder_id)
    return None



class MoveRequest(BaseModel):
    item_id: int
    item_type: str # 'file' or 'folder'
    target_folder_id: Optional[int]

@router.post("/move")
async def move_item(request: MoveRequest, user: str = Depends(get_current_user)):
    print(f"DEBUG: Move Request: {request}")
    service = FileManagerService()
    try:
        service.move_item(request.item_id, request.item_type, request.target_folder_id)
        return {"message": "Moved successfully"}
    except Exception as e:
        print(f"DEBUG: Move Error: {e}")
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(e))
@router.post("/copy")
async def copy_item(request: MoveRequest, user: str = Depends(get_current_user)):
    print(f"DEBUG: Copy Request: {request}")
    service = FileManagerService()
    
    # Resolve user ID from username
    from app.infrastructure.repositories import UserRepository
    user_repo = UserRepository()
    u_obj = user_repo.get_by_username(user)
    u_id = u_obj['id'] if u_obj else None

    try:
        service.copy_item(request.item_id, request.item_type, request.target_folder_id, user_id=u_id)
        return {"message": "Copied successfully"}
    except Exception as e:
        print(f"DEBUG: Copy Error: {e}")
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(e))


class StarRequest(BaseModel):
    item_id: int
    item_type: str

@router.post("/star")
async def toggle_star(request: StarRequest, user: str = Depends(get_current_user)):
    service = FileManagerService()
    service.toggle_star(request.item_id, request.item_type)
    return {"message": "Toggled star"}
