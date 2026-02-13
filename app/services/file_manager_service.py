from app.infrastructure.repositories import FileManagerRepository, UserRepository
from app.domain.schemas import FolderContents, FolderCreate
import os

class FileManagerService:
    def __init__(self):
        self.repo = FileManagerRepository()

    def get_available_filename(self, name: str, folder_id: int):
        # Clean name
        base_name, ext = os.path.splitext(name)
        
        # Check original
        if not self.repo.check_file_exists(name, folder_id):
            return name
            
        # Collision found, iterate
        counter = 1
        while True:
            new_name = f"{base_name} ({counter}){ext}"
            if not self.repo.check_file_exists(new_name, folder_id):
                return new_name
            counter += 1

    def get_contents(self, folder_id: int = None) -> FolderContents:
        folders, files = self.repo.get_folder_contents(folder_id)
        breadcrumbs = self.repo.get_breadcrumbs(folder_id)
        
        # Calculate storage usage
        storage_used = self.repo.get_total_usage()

        from app.core.config import settings
        
        return FolderContents(
            current_folder_id=folder_id,
            breadcrumbs=breadcrumbs,
            folders=folders,
            files=files,
            storage_used=storage_used,
            storage_limit=settings.STORAGE_LIMIT_BYTES
        )

    def get_trash(self, user_id: int = None) -> FolderContents:
        folders, files = self.repo.get_trash_contents(user_id)
        # No breadcrumbs for trash flat view usually, or just root
        
        from app.core.config import settings
        return FolderContents(
            current_folder_id=None,
            breadcrumbs=[{"id": None, "name": "Papelera"}],
            folders=folders,
            files=files,
            storage_used=self.repo.get_total_usage(),
            storage_limit=settings.STORAGE_LIMIT_BYTES
        )

    def create_new_folder(self, folder_data: FolderCreate, username: str):
        # Resolve user_id from username
        user_repo = UserRepository()
        user = user_repo.get_by_username(username)
        if not user:
            raise Exception("User not found")
        
        return self.repo.create_folder(
            name=folder_data.name,
            parent_id=folder_data.parent_folder_id,
            user_id=user["id"],
            desc=folder_data.description
        )

    def save_file_metadata(self, filename, path, size, content_type, folder_id, username):
        user_repo = UserRepository()
        user = user_repo.get_by_username(username)
        return self.repo.register_file(filename, path, size, content_type, folder_id, user['id'])

    def delete_folder(self, folder_id: int):
        self.repo.delete_folder(folder_id)

    def delete_file(self, file_id: int):
        self.repo.delete_file(file_id)

    def restore_folder(self, folder_id: int):
        self.repo.restore_folder(folder_id)

    def restore_file(self, file_id: int):
        self.repo.restore_file(file_id)

    def delete_folder_forever(self, folder_id: int):
        paths = self.repo.delete_folder_forever(folder_id)
        for p in paths:
            if p and os.path.exists(p):
                try:
                    os.remove(p)
                except OSError:
                    pass # Log handling could be better

    def delete_file_forever(self, file_id: int):
        path = self.repo.delete_file_forever(file_id)
        if path and os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass

    def get_file_metadata(self, file_id: int):
        return self.repo.get_file_path(file_id)

    def get_total_usage(self):
        return self.repo.get_total_usage()

    def move_item(self, item_id: int, item_type: str, target_folder_id: int):
        self.repo.move_item(item_id, item_type, target_folder_id)

    def copy_item(self, item_id: int, item_type: str, target_folder_id: int, user_id: int = None):
        import shutil
        import uuid
        
        # Helper to copy a file
        def copy_file_internal(fid, target_pid):
            meta = self.repo.get_file_path(fid)
            if not meta or not meta['path'] or not os.path.exists(meta['path']):
                return # Skip invalid
            
            # Generate new path
            new_filename = f"copy_{uuid.uuid4().hex}_{meta['name']}"
            base_dir = os.path.dirname(meta['path'])
            new_path = os.path.join(base_dir, new_filename)
            
            shutil.copy2(meta['path'], new_path)
            
            # DB Register
            # We assume user_id is passed or we reuse original owner? Let's use current user if passed
            owner = user_id if user_id else 1 # Fallback or original?
            
            self.repo.register_file(
                name=meta['name'], # Keep original name in display
                path=new_path,
                size=os.path.getsize(new_path),
                content_type=meta['content_type'],
                folder_id=target_pid,
                user_id=owner
            )

        # Helper to copy folder recursively
        def copy_folder_recursive(source_fid, target_pid):
            meta = self.repo.get_folder_metadata(source_fid)
            if not meta: return
            
            # Create new folder
            new_fid = self.repo.create_folder(
                name=meta['name'],
                parent_id=target_pid,
                user_id=user_id if user_id else meta['created_by'],
                desc=meta['description']
            )
            
            # Get contents
            folders, files = self.repo.get_folder_contents(source_fid)
            
            # Copy files
            for f in files:
                copy_file_internal(f['file_id'], new_fid)
                
            # Recurse folders
            for f in folders:
                copy_folder_recursive(f['folder_id'], new_fid)

        if item_type == 'file':
            copy_file_internal(item_id, target_folder_id)
        elif item_type == 'folder':
            copy_folder_recursive(item_id, target_folder_id)

    def toggle_star(self, item_id: int, item_type: str):
        self.repo.toggle_star(item_id, item_type)

    def get_starred(self) -> FolderContents:
        folders, files = self.repo.get_starred_items()
        from app.core.config import settings
        return FolderContents(
            current_folder_id=None,
            breadcrumbs=[{"id": None, "name": "Destacados"}],
            folders=folders,
            files=files,
            storage_used=self.repo.get_total_usage(),
            storage_limit=settings.STORAGE_LIMIT_BYTES
        )

    def search(self, query: str) -> FolderContents:
        folders, files = self.repo.search_items(query)
        from app.core.config import settings
        return FolderContents(
            current_folder_id=None,
            breadcrumbs=[{"id": None, "name": f"Búsqueda: {query}"}],
            folders=folders,
            files=files,
            storage_used=self.repo.get_total_usage(),
            storage_limit=settings.STORAGE_LIMIT_BYTES
        )
    def get_folder_details(self, folder_id: int):
        # Basic metadata
        meta = self.repo.get_folder_metadata(folder_id)
        if not meta:
            return None
            
        # Recursive size
        total_size = self.repo.calculate_folder_size(folder_id)
        
        # Immediate counts (optional, can be done via get_contents but that's heavier)
        # For now, let's just return what we have.
        # If we want File/Folder counts, we might need another DB call or reuse get_contents count?
        # Let's keep it simple: Size is the main request.
        
        return {
            "name": meta['name'],
            "description": meta['description'],
            "created_by": meta['created_by'], # User ID
            "size": total_size
        }
