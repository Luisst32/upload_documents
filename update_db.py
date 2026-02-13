from app.infrastructure.database import get_db_connection

def migrate():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        # 1. Fix Users table: Add Primary Key if missing
        print("Checking/Adding PRIMARY KEY to users...")
        # Check if PK exists
        cursor.execute("SELECT 1 FROM pg_constraint WHERE conrelid = 'users'::regclass AND contype = 'p'")
        if not cursor.fetchone():
            print("Adding Primary Key to users(userid)...")
            cursor.execute("ALTER TABLE users ADD CONSTRAINT pk_users PRIMARY KEY (userid)")
        else:
            print("Users table already has a Primary Key.")

        # 2. Create Devices Table
        print("Creating Devices table...")
        query = """
        CREATE TABLE IF NOT EXISTS Devices (
            DeviceID SERIAL PRIMARY KEY,
            UserID INTEGER NOT NULL,
            Name VARCHAR(100) NOT NULL,
            MacAddress VARCHAR(17) NOT NULL,
            BroadcastIP VARCHAR(15) DEFAULT '255.255.255.255',
            CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            
            CONSTRAINT FK_Devices_User FOREIGN KEY (UserID) REFERENCES Users(UserID)
        );
        
        CREATE INDEX IF NOT EXISTS idx_devices_user ON Devices(UserID);
        """
        cursor.execute(query)
        print("Devices table created successfully.")
        
    except Exception as e:
        print(f"Error during migration: {e}")
        # Explicitly rollback might not be needed with autocommit but good practice if not autocommit
        # But here autocommit is True.
    finally:
        conn.close()

if __name__ == "__main__":
    migrate()
