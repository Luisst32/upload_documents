from app.infrastructure.database import get_db_connection

def create_table():
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS ContainerSettings (
                ContainerID VARCHAR(255) PRIMARY KEY,
                IsMinecraft BOOLEAN DEFAULT FALSE,
                LastKnownName VARCHAR(255)
            );
        """)
        conn.commit()
        print("Table ContainerSettings created successfully.")
    except Exception as e:
        print(f"Error: {e}")
    finally:
        conn.close()

if __name__ == "__main__":
    create_table()
