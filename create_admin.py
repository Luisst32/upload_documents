from app.infrastructure.database import get_db_connection
from app.core.security import get_password_hash
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def create_admin_user():
    username = "admin"
    password = "password123"
    email = "admin@example.com"

    conn = get_db_connection()
    cursor = conn.cursor()

    # Check if exists
    cursor.execute("SELECT UserID FROM Users WHERE Username = %s", (username,))
    if cursor.fetchone():
        logger.info(f"El usuario '{username}' ya existe.")
        return

    hashed_pw = get_password_hash(password)
    
    try:
        query = """
        INSERT INTO Users (Username, Email, PasswordHash, IsActive)
        VALUES (%s, %s, %s, TRUE)
        """
        cursor.execute(query, (username, email, hashed_pw))
        logger.info(f"✅ Usuario creado exitosamente.")
        logger.info(f"👤 Username: {username}")
        logger.info(f"🔑 Password: {password}")
    except Exception as e:
        logger.error(f"Error creando usuario: {e}")

if __name__ == "__main__":
    create_admin_user()
