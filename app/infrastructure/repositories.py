from app.infrastructure.database import get_db_connection
from app.domain.schemas import UserCreate, UserResponse, DeviceCreate
from app.core.security import get_password_hash
import psycopg2

class UserRepository:
    def get_by_username(self, username: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT UserID, Username, Email, PasswordHash, IsActive FROM Users WHERE Username = %s"
        cursor.execute(query, (username,))
        row = cursor.fetchone()
        if row:
            # Postgres lowercases column names in NamedTupleCursor unless quoted
            return {
                "id": row.userid,
                "username": row.username,
                "email": row.email,
                "password_hash": row.passwordhash,
                "is_active": row.isactive
            }
        return None

    def create(self, user: UserCreate):
        conn = get_db_connection()
        cursor = conn.cursor()
        hashed_pw = get_password_hash(user.password)
        
        query = """
        INSERT INTO Users (Username, Email, PasswordHash, IsActive)
        VALUES (%s, %s, %s, TRUE)
        RETURNING UserID
        """
        try:
            cursor.execute(query, (user.username, user.email, hashed_pw))
            user_id = cursor.fetchone().userid
            # conn.commit() # Autocommit is on in database.py
            return {
                "id": user_id,
                "username": user.username,
                "email": user.email,
                "is_active": True
            }
        except psycopg2.IntegrityError:
            return None

class FileManagerRepository:
    def get_folder_contents(self, folder_id: int = None):
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get Folders
        # ParentFolderID check: (ParentFolderID IS NULL AND %s IS NULL) OR ParentFolderID = %s
        query_folders = """
            SELECT FolderID, Name, Description, ParentFolderID, CreatedAt, CreatedBy, IsStarred
            FROM Folders 
            WHERE IsDeleted = FALSE AND (ParentFolderID IS NULL AND %s IS NULL OR ParentFolderID = %s)
        """
        cursor.execute(query_folders, (folder_id, folder_id))
        folders = []
        for row in cursor.fetchall():
            folders.append({
                "id": row.folderid,
                "name": row.name,
                "description": row.description,
                "parent_id": row.parentfolderid,
                "created_at": row.createdat,
                "created_by": row.createdby,
                "is_starred": row.isstarred if hasattr(row, 'isstarred') else False
            })

        # Get Files
        query_files = """
            SELECT FileID, Name, "Size", ContentType, UploadedAt, UploadedBy, FolderID, IsStarred
            FROM Files
            WHERE IsDeleted = FALSE AND (FolderID IS NULL AND %s IS NULL OR FolderID = %s)
        """
        cursor.execute(query_files, (folder_id, folder_id))
        files = []
        for row in cursor.fetchall():
            files.append({
                "id": row.fileid,
                "name": row.name,
                "size": row.Size,
                "type": row.contenttype,
                "uploaded_at": row.uploadedat,
                "uploaded_by": row.uploadedby,
                "folder_id": row.folderid,
                "is_starred": row.isstarred if hasattr(row, 'isstarred') else False
            })
            
        return folders, files

    def get_trash_contents(self, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get Deleted Folders
        query_folders = """
            SELECT FolderID, Name, Description, ParentFolderID, CreatedAt, CreatedBy 
            FROM Folders 
            WHERE IsDeleted = TRUE
        """
        cursor.execute(query_folders)
        folders = []
        for row in cursor.fetchall():
            folders.append({
                "id": row.folderid,
                "name": row.name,
                "description": row.description,
                "parent_id": row.parentfolderid,
                "created_at": row.createdat,
                "created_by": row.createdby
            })

        # Get Deleted Files
        query_files = """
            SELECT FileID, Name, "Size", ContentType, UploadedAt, UploadedBy, FolderID
            FROM Files
            WHERE IsDeleted = TRUE
        """
        cursor.execute(query_files)
        files = []
        for row in cursor.fetchall():
            files.append({
                "id": row.fileid,
                "name": row.name,
                "size": row.Size,
                "type": row.contenttype,
                "uploaded_at": row.uploadedat,
                "uploaded_by": row.uploadedby,
                "folder_id": row.folderid
            })
            
        return folders, files

    def create_folder(self, name: str, parent_id: int, user_id: int, desc: str = None):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = """
            INSERT INTO Folders (Name, ParentFolderID, CreatedBy, Description)
            VALUES (%s, %s, %s, %s)
            RETURNING FolderID
        """
        cursor.execute(query, (name, parent_id, user_id, desc))
        result = cursor.fetchone().folderid
        return result

    def register_file(self, name: str, path: str, size: int, content_type: str, folder_id: int, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = """
            INSERT INTO Files (Name, StoredPath, "Size", ContentType, FolderID, UploadedBy)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING FileID
        """
        cursor.execute(query, (name, path, size, content_type, folder_id, user_id))
        result = cursor.fetchone().fileid
        return result

    def get_breadcrumbs(self, folder_id: int):
        if folder_id is None:
            return []
        
        # Recursive CTE for breadcrumbs
        query = """
            WITH RECURSIVE CTE AS (
                SELECT FolderID, Name, ParentFolderID, 0 AS Level
                FROM Folders WHERE FolderID = %s
                UNION ALL
                SELECT f.FolderID, f.Name, f.ParentFolderID, c.Level + 1
                FROM Folders f
                INNER JOIN CTE c ON f.FolderID = c.ParentFolderID
            )
            SELECT FolderID, Name FROM CTE ORDER BY Level DESC
        """
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(query, (folder_id,))
        
        breadcrumbs = []
        for row in cursor.fetchall():
            breadcrumbs.append({"id": row.folderid, "name": row.name})
        return breadcrumbs

    def delete_folder(self, folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        # Mark folder as deleted
        query_folder = "UPDATE Folders SET IsDeleted = TRUE WHERE FolderID = %s"
        cursor.execute(query_folder, (folder_id,))
        # Mark files in folder as deleted
        query_files = "UPDATE Files SET IsDeleted = TRUE WHERE FolderID = %s"
        cursor.execute(query_files, (folder_id,))

    def delete_file(self, file_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "UPDATE Files SET IsDeleted = TRUE WHERE FileID = %s"
        cursor.execute(query, (file_id,))

    def restore_folder(self, folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        # Restore folder
        query = "UPDATE Folders SET IsDeleted = FALSE WHERE FolderID = %s"
        cursor.execute(query, (folder_id,))
        # Restore files (optional: usually we only restore the container, but user might expect contents too.
        # For simple trash logic, we can restore contents too)
        query_files = "UPDATE Files SET IsDeleted = FALSE WHERE FolderID = %s"
        cursor.execute(query_files, (folder_id,))

    def restore_file(self, file_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "UPDATE Files SET IsDeleted = FALSE WHERE FileID = %s"
        cursor.execute(query, (file_id,))

    def delete_folder_forever(self, folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        # Get files to delete physically
        cursor.execute("SELECT StoredPath FROM Files WHERE FolderID = %s", (folder_id,))
        file_paths = [row.storedpath for row in cursor.fetchall()]
        
        # Delete from DB
        cursor.execute("DELETE FROM Files WHERE FolderID = %s", (folder_id,))
        cursor.execute("DELETE FROM Folders WHERE FolderID = %s", (folder_id,))
        
        return file_paths

    def delete_file_forever(self, file_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        # Get path
        cursor.execute("SELECT StoredPath FROM Files WHERE FileID = %s", (file_id,))
        row = cursor.fetchone()
        path = row.storedpath if row else None
        
        if path:
            cursor.execute("DELETE FROM Files WHERE FileID = %s", (file_id,))
            
        return path

    def get_file_path(self, file_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT StoredPath, ContentType, Name FROM Files WHERE FileID = %s"
        cursor.execute(query, (file_id,))
        row = cursor.fetchone()
        if row:
            return {"path": row.storedpath, "content_type": row.contenttype, "name": row.name}
        return None

    def check_file_exists(self, name: str, folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT 1 FROM Files WHERE IsDeleted = FALSE AND Name = %s AND (FolderID IS NULL AND %s IS NULL OR FolderID = %s)"
        cursor.execute(query, (name, folder_id, folder_id))
        return cursor.fetchone() is not None

    def get_total_usage(self):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT SUM(\"Size\") FROM Files WHERE IsDeleted = FALSE"
        cursor.execute(query)
        result = cursor.fetchone()[0]
        return result if result else 0

    def move_item(self, item_id: int, item_type: str, target_folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        
        table = "Folders" if item_type == "folder" else "Files"
        id_col = "FolderID" if item_type == "folder" else "FileID"
        parent_col = "ParentFolderID" if item_type == "folder" else "FolderID"
        
        # Validation: prevent self-move or circular move (basic)
        if item_type == "folder" and item_id == target_folder_id:
            raise ValueError("Cannot move folder into itself")
            
        # Check if target folder exists (if not root)
        if target_folder_id is not None:
             cursor.execute("SELECT 1 FROM Folders WHERE FolderID = %s", (target_folder_id,))
             if not cursor.fetchone():
                 raise ValueError("Target folder not found")

        query = f"UPDATE {table} SET {parent_col} = %s WHERE {id_col} = %s"
        cursor.execute(query, (target_folder_id, item_id))

    def get_folder_metadata(self, folder_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT Name, Description, CreatedBy FROM Folders WHERE FolderID = %s"
        cursor.execute(query, (folder_id,))
        row = cursor.fetchone()
        if row:
            return {"name": row.name, "description": row.description, "created_by": row.createdby}
        return None

    def toggle_star(self, item_id: int, item_type: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        table = "Folders" if item_type == "folder" else "Files"
        id_col = "FolderID" if item_type == "folder" else "FileID"
        
        # Toggle boolean (NOT) - COALESCE handles NULLs
        query = f"UPDATE {table} SET IsStarred = NOT COALESCE(IsStarred, FALSE) WHERE {id_col} = %s"
        cursor.execute(query, (item_id,))

    def get_starred_items(self):
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Folders
        cursor.execute("SELECT FolderID, Name, Description, ParentFolderID, CreatedAt, CreatedBy, IsStarred FROM Folders WHERE IsDeleted = FALSE AND IsStarred = TRUE")
        folders = []
        for row in cursor.fetchall():
            folders.append({
                "id": row.folderid,
                "name": row.name,
                "description": row.description,
                "parent_id": row.parentfolderid,
                "created_at": row.createdat,
                "created_by": row.createdby,
                "is_starred": True
            })

        # Files
        cursor.execute("SELECT FileID, Name, \"Size\", ContentType, UploadedAt, UploadedBy, FolderID, IsStarred FROM Files WHERE IsDeleted = FALSE AND IsStarred = TRUE")
        files = []
        for row in cursor.fetchall():
            files.append({
                "id": row.fileid,
                "name": row.name,
                "size": row.Size,
                "type": row.contenttype,
                "uploaded_at": row.uploadedat,
                "uploaded_by": row.uploadedby,
                "folder_id": row.folderid,
                "is_starred": True
            })
        return folders, files

    def calculate_folder_size(self, folder_id: int):
        if folder_id is None:
            return 0
            
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Recursive CTE to get all subfolder IDs including the root
        query = """
            WITH RECURSIVE Subfolders AS (
                SELECT FolderID FROM Folders WHERE FolderID = %s AND IsDeleted = FALSE
                UNION ALL
                SELECT f.FolderID FROM Folders f
                INNER JOIN Subfolders s ON f.ParentFolderID = s.FolderID
                WHERE f.IsDeleted = FALSE
            )
            SELECT SUM("Size") FROM Files 
            WHERE FolderID IN (SELECT FolderID FROM Subfolders) AND IsDeleted = FALSE
        """
        cursor.execute(query, (folder_id,))
        result = cursor.fetchone()[0]
        return result if result else 0

    def search_items(self, query_str: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        term = f"%{query_str}%"
        start_term = f"{query_str}%"
        exact_term = query_str
        
        # Folders: Join with self (p) to get parent name
        folder_query = """
            SELECT f.FolderID, f.Name, f.Description, f.ParentFolderID, f.CreatedAt, f.CreatedBy, f.IsStarred,
            p.Name as ParentName,
            CASE 
                WHEN f.Name = %s THEN 1
                WHEN f.Name LIKE %s THEN 2
                ELSE 3
            END as Rank
            FROM Folders f
            LEFT JOIN Folders p ON f.ParentFolderID = p.FolderID
            WHERE f.IsDeleted = FALSE AND f.Name LIKE %s
            ORDER BY Rank ASC, f.Name ASC
        """
        cursor.execute(folder_query, (exact_term, start_term, term))
        folders = []
        for row in cursor.fetchall():
            folders.append({
                "id": row.folderid,
                "name": row.name,
                "description": row.description,
                "parent_id": row.parentfolderid,
                "created_at": row.createdat,
                "created_by": row.createdby,
                "is_starred": row.isstarred if hasattr(row, 'isstarred') else False,
                "parent_name": row.parentname
            })

        # Files: Join with Folders (p) to get parent (folder) name
        file_query = """
            SELECT f.FileID, f.Name, f."Size", f.ContentType, f.UploadedAt, f.UploadedBy, f.FolderID, f.IsStarred,
            p.Name as ParentName,
            CASE 
                WHEN f.Name = %s THEN 1
                WHEN f.Name LIKE %s THEN 2
                ELSE 3
            END as Rank
            FROM Files f
            LEFT JOIN Folders p ON f.FolderID = p.FolderID
            WHERE f.IsDeleted = FALSE AND f.Name LIKE %s
            ORDER BY Rank ASC, f.Name ASC
        """
        cursor.execute(file_query, (exact_term, start_term, term))
        files = []
        for row in cursor.fetchall():
            files.append({
                "id": row.fileid,
                "name": row.name,
                "size": row.Size,
                "type": row.contenttype,
                "uploaded_at": row.uploadedat,
                "uploaded_by": row.uploadedby,
                "folder_id": row.folderid,
                "is_starred": row.isstarred if hasattr(row, 'isstarred') else False,
                "parent_name": row.parentname
            })
        return folders, files


class DeviceRepository:
    def get_user_devices(self, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT DeviceID, Name, MacAddress, BroadcastIP FROM Devices WHERE UserID = %s"
        cursor.execute(query, (user_id,))
        rows = cursor.fetchall()
        
        devices = []
        for row in rows:
            devices.append({
                "id": row.deviceid,
                "name": row.name,
                "mac_address": row.macaddress,
                "broadcast_ip": row.broadcastip,
                "user_id": user_id
            })
        return devices

    def create(self, device: DeviceCreate, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = """
        INSERT INTO Devices (UserID, Name, MacAddress, BroadcastIP)
        VALUES (%s, %s, %s, %s)
        RETURNING DeviceID
        """
        try:
            cursor.execute(query, (user_id, device.name, device.mac_address, device.broadcast_ip))
            device_id = cursor.fetchone().deviceid
            return {
                "id": device_id,
                "user_id": user_id,
                "name": device.name,
                "mac_address": device.mac_address,
                "broadcast_ip": device.broadcast_ip
            }
        except Exception as e:
            print(f"Error created device: {e}")
            return None

    def delete(self, device_id: int, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "DELETE FROM Devices WHERE DeviceID = %s AND UserID = %s RETURNING DeviceID"
        cursor.execute(query, (device_id, user_id))
        return cursor.fetchone() is not None

    def get_device(self, device_id: int, user_id: int):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT DeviceID, Name, MacAddress, BroadcastIP FROM Devices WHERE DeviceID = %s AND UserID = %s"
        cursor.execute(query, (device_id, user_id))
        row = cursor.fetchone()
        if row:
             return {
                "id": row.deviceid,
                "name": row.name,
                "mac_address": row.macaddress,
                "broadcast_ip": row.broadcastip,
                "user_id": user_id
            }
        return None

class DockerSettingsRepository:
    def get_settings(self, container_id: str):
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT IsMinecraft, RconPassword FROM ContainerSettings WHERE ContainerID = %s"
        cursor.execute(query, (container_id,))
        row = cursor.fetchone()
        if row:
            return {"is_minecraft": row.isminecraft, "rcon_password": row.rconpassword}
        return {"is_minecraft": False, "rcon_password": None}

    def set_minecraft_mode(self, container_id: str, is_minecraft: bool, name: str = None, rcon_password: str = None):
        conn = get_db_connection()
        cursor = conn.cursor()
        # Upsert logic (Insert on conflict update)
        # Handle password update only if provided (to avoid clearing it if just toggling mode)
        # But for simplicity, we usually send everything. Let's assume we send current value if not changing.
        
        query = """
            INSERT INTO ContainerSettings (ContainerID, IsMinecraft, LastKnownName, RconPassword)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (ContainerID) 
            DO UPDATE SET 
                IsMinecraft = EXCLUDED.IsMinecraft, 
                LastKnownName = EXCLUDED.LastKnownName,
                RconPassword = COALESCE(EXCLUDED.RconPassword, ContainerSettings.RconPassword)
        """
        cursor.execute(query, (container_id, is_minecraft, name, rcon_password))
        # Autocommit is on

