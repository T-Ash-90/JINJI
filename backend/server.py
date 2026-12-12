from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import config
from api import router

# Project root = parent of backend/
ROOT = Path(__file__).resolve().parent.parent

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        f"http://localhost:{config.PORT}",
        f"http://{config.HOST}:{config.PORT}",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/status")
def status():
    return {"app": "JINJI", "pid": __import__("os").getpid()}


app.mount("/assets", StaticFiles(directory=ROOT / "frontend" / "assets"), name="assets")
app.mount("/", StaticFiles(directory=ROOT / "frontend", html=True), name="frontend")
