import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    PROJECT_NAME: str = "Cloud File Manager"
    PROJECT_VERSION: str = "1.0.0"

    DB_HOST: str = os.getenv("POSTGRES_HOST", "db")
    DB_PORT: str = os.getenv("POSTGRES_PORT", "5432")
    DB_USER: str = os.getenv("POSTGRES_USER", "postgres")
    DB_PASSWORD: str = os.getenv("POSTGRES_PASSWORD", "")
    DB_NAME: str = os.getenv("POSTGRES_DB", "CloudFileManagerDB")
    # DB_TRUSTED_CONNECTION removed as it is SQL Server specific

    SECRET_KEY: str = os.getenv("SECRET_KEY", "supersecretkey_change_me_in_production")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 30))
    STORAGE_LIMIT_BYTES: int = int(os.getenv("STORAGE_LIMIT_BYTES", 2 * 1024 * 1024 * 1024)) # 10 GB default
    API_VERSION: str = "v1-optimization-fix"

settings = Settings()
