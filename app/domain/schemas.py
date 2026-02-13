from pydantic import BaseModel
from typing import Optional, List, Any
from datetime import datetime

# --- Token ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

# --- User ---
class UserBase(BaseModel):
    username: str
    email: Optional[str] = None

class UserCreate(UserBase):
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class UserResponse(UserBase):
    id: int
    is_active: bool

    class Config:
        from_attributes = True

# --- Files & Folders ---
class FileResponse(BaseModel):
    id: int
    name: str
    size: int
    type: Optional[str] = None
    url: Optional[str] = None
    is_starred: Optional[bool] = False
    parent_name: Optional[str] = None
    uploaded_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class FolderResponse(BaseModel):
    id: int
    name: str
    parent_id: Optional[int] = None
    is_starred: Optional[bool] = False
    parent_name: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class FolderCreate(BaseModel):
    name: str
    parent_id: Optional[int] = None

class FolderContents(BaseModel):
    current_folder_id: Optional[int]
    breadcrumbs: List[dict]
    folders: List[FolderResponse]
    files: List[FileResponse]
    storage_used: Optional[int] = 0
    storage_limit: Optional[int] = 0

# --- Devices ---
class DeviceBase(BaseModel):
    name: str
    mac_address: str
    broadcast_ip: Optional[str] = "255.255.255.255"

class DeviceCreate(DeviceBase):
    pass

class DeviceResponse(DeviceBase):
    id: int
    user_id: int

    class Config:
        from_attributes = True
