from app.infrastructure.repositories import UserRepository
from app.domain.schemas import UserCreate, UserLogin, Token
from app.core.security import verify_password, create_access_token
from fastapi import HTTPException, status

class AuthService:
    def __init__(self):
        self.repository = UserRepository()

    def register_user(self, user: UserCreate):
        existing_user = self.repository.get_by_username(user.username)
        if existing_user:
            raise HTTPException(status_code=400, detail="Username already registered")
        
        new_user = self.repository.create(user)
        if not new_user:
             raise HTTPException(status_code=400, detail="Error creating user, email or username might be taken")
        return new_user

    def authenticate_user(self, user_login: UserLogin):
        user = self.repository.get_by_username(user_login.username)
        if not user:
            return None
        if not verify_password(user_login.password, user["password_hash"]):
            return None
        return user

    def login(self, user_login: UserLogin) -> Token:
        user = self.authenticate_user(user_login)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect username or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        access_token = create_access_token(data={"sub": user["username"]})
        return Token(access_token=access_token, token_type="bearer")
