from app.infrastructure.database import get_db_connection

def migrate_table():
    conn = get_db_connection()
    try:
        cur = conn.cursor()
        # Add RconPassword column if not exists
        cur.execute("""
            ALTER TABLE ContainerSettings 
            ADD COLUMN IF NOT EXISTS RconPassword VARCHAR(255);
        """)
        conn.commit()
        print("Column RconPassword added successfully.")
    except Exception as e:
        print(f"Error: {e}")
    finally:
        conn.close()

if __name__ == "__main__":
    migrate_table()
