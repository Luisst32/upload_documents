from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from app.api.deps import get_current_user
from app.domain.schemas import DeviceCreate, DeviceResponse, UserResponse
from app.infrastructure.repositories import DeviceRepository, UserRepository
from app.services.wol_service import send_magic_packet

router = APIRouter(
    prefix="/devices",
    tags=["devices"]
)

device_repo = DeviceRepository()
user_repo = UserRepository()

async def get_current_user_obj(username: str = Depends(get_current_user)):
    user = user_repo.get_by_username(username)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.get("/", response_model=List[DeviceResponse])
async def get_devices(current_user: dict = Depends(get_current_user_obj)):
    return device_repo.get_user_devices(current_user['id'])

@router.post("/", response_model=DeviceResponse)
async def create_device(device: DeviceCreate, current_user: dict = Depends(get_current_user_obj)):
    new_device = device_repo.create(device, current_user['id'])
    if not new_device:
        raise HTTPException(status_code=500, detail="Could not create device")
    return new_device

@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_device(device_id: int, current_user: dict = Depends(get_current_user_obj)):
    success = device_repo.delete(device_id, current_user['id'])
    if not success:
        raise HTTPException(status_code=404, detail="Device not found")
    return None

@router.post("/{device_id}/wake")
async def wake_device(device_id: int, current_user: dict = Depends(get_current_user_obj)):
    device = device_repo.get_device(device_id, current_user['id'])
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    
    try:
        send_magic_packet(device['mac_address'], device['broadcast_ip'])
        return {"message": f"Magic packet sent to {device['name']}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to send WOL packet: {str(e)}")
