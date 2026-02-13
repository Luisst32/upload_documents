from fastapi import APIRouter, Depends, HTTPException, status
from app.services.docker_service import DockerService
from app.core.config import settings
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from pydantic import BaseModel
import re

class DockerCommand(BaseModel):
    command: str
    is_minecraft: bool = False

router = APIRouter(prefix="/api/docker", tags=["docker"])
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="auth/token")

def get_current_user_admin(token: str = Depends(oauth2_scheme)):
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        if username != "admin": # Hardcoded admin check
            raise HTTPException(status_code=403, detail="Not authorized")
        return username
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid credentials")

from app.infrastructure.repositories import DockerSettingsRepository

@router.get("/containers")
async def list_containers(user: str = Depends(get_current_user_admin)):
    service = DockerService()
    repo = DockerSettingsRepository()
    if not service.connected:
        return {"error": "Docker not running or not found", "containers": []}
    
    containers = service.list_containers()
    # Enrich with DB settings
    for c in containers:
        settings = repo.get_settings(c['id'])
        c['is_minecraft'] = settings['is_minecraft']
        # Do NOT return password to frontend list for security (optional, but safer)
        # Or return it so user can see it in settings? Returning masked or real is fine for admin tool.
        c['rcon_password'] = settings.get('rcon_password') 
        
    return {"containers": containers}

@router.post("/containers/{container_id}/settings")
async def update_container_settings(container_id: str, settings: dict, user: str = Depends(get_current_user_admin)):
    repo = DockerSettingsRepository()
    is_mc = settings.get('is_minecraft', False)
    name = settings.get('name', 'Unknown')
    rcon_pw = settings.get('rcon_password')
    repo.set_minecraft_mode(container_id, is_mc, name, rcon_pw)
    return {"message": "Settings updated"}

@router.get("/containers/{container_id}/players")
async def get_minecraft_players(container_id: str, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    repo = DockerSettingsRepository()
    
    # Get password from DB
    settings = repo.get_settings(container_id)
    rcon_pw = settings.get('rcon_password')
    
    res = service.execute_command(container_id, "list", is_minecraft=True, rcon_password=rcon_pw)
    
    if "error" in res or res['exit_code'] != 0:
        return {"players": [], "count": 0, "max": 0, "raw": res.get("output", "Error")}
        
    output = res['output'].strip()
    
    # Simple parsing logic
    # Regex for "There are X of a max of Y players online: P1, P2"
    # Handles "There are 0 of a max of 20 players online" and "... online: P1"
    # Case insensitive flag (?i) is not valid inside Python string pattern here, use re.IGNORECASE
    pattern = r"there\s+are\s+(\d+)\s+of\s+a\s+max\s+of\s+(\d+)\s+players\s+online:?(.*)"
    match = re.search(pattern, output, re.IGNORECASE)
    
    if match:
        count = int(match.group(1))
        max_players = int(match.group(2))
        players_str = match.group(3).strip()
        players = [p.strip() for p in players_str.split(',')] if players_str else []
        return {"players": players, "count": count, "max": max_players}
    
    return {"players": [], "count": 0, "max": 0, "raw": output}

@router.post("/containers/{container_id}/start")
async def start_container(container_id: str, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    if service.start_container(container_id):
        return {"message": "Container started"}
    raise HTTPException(status_code=500, detail="Failed to start container")

@router.post("/containers/{container_id}/stop")
async def stop_container(container_id: str, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    if service.stop_container(container_id):
        return {"message": "Container stopped"}
    raise HTTPException(status_code=500, detail="Failed to stop container")

@router.post("/containers/{container_id}/exec")
async def execute_command(container_id: str, cmd: DockerCommand, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    repo = DockerSettingsRepository()
    
    rcon_pw = None
    if cmd.is_minecraft:
         settings = repo.get_settings(container_id)
         rcon_pw = settings.get('rcon_password')
         
    result = service.execute_command(container_id, cmd.command, cmd.is_minecraft, rcon_password=rcon_pw)
    if "error" in result:
        # If it's an RCON error, it might return exit code 1 but also an error string?
        # DockerService execute_command only returns "error" on exception.
        # If exit_code != 0, it returns that in result.
        raise HTTPException(status_code=500, detail=result["error"])
    return result

@router.get("/containers/{container_id}/logs")
async def get_container_logs(container_id: str, tail: int = 100, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    result = service.get_logs(container_id, tail)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result

@router.get("/containers/{container_id}/stats")
async def get_container_stats(container_id: str, user: str = Depends(get_current_user_admin)):
    service = DockerService()
    result = service.get_stats(container_id)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result
