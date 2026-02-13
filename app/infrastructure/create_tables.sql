-- PostgreSQL Schema for Cloud File Manager

-- Users Table
CREATE TABLE IF NOT EXISTS Users (
    UserID SERIAL PRIMARY KEY,
    Username VARCHAR(50) NOT NULL UNIQUE,
    Email VARCHAR(100) NOT NULL UNIQUE,
    PasswordHash VARCHAR(255) NOT NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    IsActive BOOLEAN DEFAULT TRUE
);

-- Folders Table
CREATE TABLE IF NOT EXISTS Folders (
    FolderID SERIAL PRIMARY KEY,
    Name VARCHAR(255) NOT NULL,
    Description TEXT,
    ParentFolderID INTEGER NULL,
    
    -- Audit
    CreatedBy INTEGER NOT NULL,
    CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ModifiedBy INTEGER NULL,
    ModifiedAt TIMESTAMP NULL,
    
    IsDeleted BOOLEAN DEFAULT FALSE,
    IsStarred BOOLEAN DEFAULT FALSE,
    
    CONSTRAINT FK_Folders_Parent FOREIGN KEY (ParentFolderID) REFERENCES Folders(FolderID),
    CONSTRAINT FK_Folders_Creator FOREIGN KEY (CreatedBy) REFERENCES Users(UserID),
    CONSTRAINT FK_Folders_Editor FOREIGN KEY (ModifiedBy) REFERENCES Users(UserID)
);

-- Files Table
CREATE TABLE IF NOT EXISTS Files (
    FileID SERIAL PRIMARY KEY,
    Name VARCHAR(255) NOT NULL,
    StoredPath VARCHAR(500) NOT NULL,
    Description TEXT,
    
    Size BIGINT NOT NULL,
    ContentType VARCHAR(100),
    
    FolderID INTEGER NULL,
    
    -- Audit
    UploadedBy INTEGER NOT NULL,
    UploadedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ModifiedBy INTEGER NULL,
    ModifiedAt TIMESTAMP NULL,
    
    IsDeleted BOOLEAN DEFAULT FALSE,
    IsStarred BOOLEAN DEFAULT FALSE,
    
    CONSTRAINT FK_Files_Folder FOREIGN KEY (FolderID) REFERENCES Folders(FolderID),
    CONSTRAINT FK_Files_Uploader FOREIGN KEY (UploadedBy) REFERENCES Users(UserID),
    CONSTRAINT FK_Files_Editor FOREIGN KEY (ModifiedBy) REFERENCES Users(UserID)
);

-- Login Audit
CREATE TABLE IF NOT EXISTS LoginAudit (
    AuditID SERIAL PRIMARY KEY,
    UserID INTEGER REFERENCES Users(UserID),
    LoginTime TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    IPAddress VARCHAR(45),
    Status VARCHAR(20)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_folders_parent ON Folders(ParentFolderID);
CREATE INDEX IF NOT EXISTS idx_files_folder ON Files(FolderID);
CREATE INDEX IF NOT EXISTS idx_files_user ON Files(UploadedBy);

-- Container Settings for Docker
CREATE TABLE IF NOT EXISTS ContainerSettings (
    ContainerID VARCHAR(255) PRIMARY KEY,
    IsMinecraft BOOLEAN DEFAULT FALSE,
    LastKnownName VARCHAR(255)
);
