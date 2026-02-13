import psycopg2
from psycopg2.extras import NamedTupleCursor
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)

class Database:
    _connection = None

    @classmethod
    def get_connection(cls):
        if cls._connection:
            try:
                # Check if connection is alive
                cursor = cls._connection.cursor()
                cursor.execute("SELECT 1")
                return cls._connection
            except Exception:
                logger.info("Connection lost, reconnecting...")
                cls._connection = None
        
        try:
            cls._connection = psycopg2.connect(
                host=settings.DB_HOST,
                port=settings.DB_PORT,
                user=settings.DB_USER,
                password=settings.DB_PASSWORD,
                dbname=settings.DB_NAME,
                cursor_factory=NamedTupleCursor
            )
            # Ensure autocommit is on for compatibility with previous logic
            cls._connection.autocommit = True
            return cls._connection
        except Exception as e:
            logger.error(f"Error connecting to database: {e}")
            raise

def get_db_connection():
    return Database.get_connection()

def get_db_connection():
    return Database.get_connection()
