from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from app.api.routers import auth, files, pages, folders, operations, docker, devices
from app.core.config import settings
import logging

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')

app = FastAPI(title=settings.PROJECT_NAME, version=settings.PROJECT_VERSION)

# Mount static files
# Mount static files
app.mount("/static", StaticFiles(directory="app/static"), name="static")

# Add CORS Middleware
from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allows all origins
    allow_credentials=True,
    allow_methods=["*"], # Allows all methods
    allow_headers=["*"], # Allows all headers
)

@app.middleware("http")
async def add_no_cache_header(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

# Include Routers
app.include_router(auth.router)
# app.include_router(files.router) # Removed
app.include_router(operations.router) # NEW CLEAN ROUTER
app.include_router(pages.router)
app.include_router(folders.router)
app.include_router(docker.router)
app.include_router(devices.router)

@app.on_event("startup")
async def startup_event():
    pass
