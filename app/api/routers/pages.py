from fastapi import APIRouter, Request
from fastapi.templating import Jinja2Templates

router = APIRouter()
templates = Jinja2Templates(directory="app/templates")

@router.get("/", tags=["pages"])
async def read_root(request: Request):
    return templates.TemplateResponse("login.html", {"request": request})

@router.get("/login", tags=["pages"])
async def login_page(request: Request):
    return templates.TemplateResponse("login.html", {"request": request})



@router.get("/upload", tags=["pages"])
async def upload_page(request: Request):
    return templates.TemplateResponse("upload.html", {"request": request})

@router.get("/dashboard", tags=["pages"])
async def dashboard_page(request: Request):
    return templates.TemplateResponse("dashboard.html", {"request": request})
