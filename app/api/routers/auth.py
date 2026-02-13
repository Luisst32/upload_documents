from fastapi import APIRouter, Depends, Form
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.requests import Request
from app.services.auth_service import AuthService
from app.domain.schemas import UserCreate, UserLogin, Token, UserResponse
from fastapi.security import OAuth2PasswordRequestForm

router = APIRouter(prefix="/auth", tags=["auth"])
auth_service = AuthService()

from app.api.deps import get_current_user

@router.get("/me", response_model=UserResponse)
async def read_users_me(username: str = Depends(get_current_user)):
    user = auth_service.repository.get_by_username(username)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
        
    return UserResponse(
        id=user['id'],
        username=user['username'],
        email=user['email'],
        is_active=True
    )



@router.post("/token", response_model=Token)
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends()):
    # OAuth2PasswordRequestForm has username and password fields
    user_login = UserLogin(username=form_data.username, password=form_data.password)
    return auth_service.login(user_login)

@router.post("/login-ui")
async def login_ui(username: str = Form(...), password: str = Form(...)):
    user_login = UserLogin(username=username, password=password)
    token = auth_service.login(user_login)
    return JSONResponse(content={"access_token": token.access_token, "token_type": "bearer"})
