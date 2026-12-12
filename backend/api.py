from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel, Field
import subprocess
import httpx
import json
import config
from logs import log

router = APIRouter()


# -------------------------
# Chat request schema
# -------------------------
class ChatRequest(BaseModel):
    message: str
    history: list = Field(default_factory=list)
    model: str
    options: dict | None = None


# -------------------------
# Async Ollama Stream
# -------------------------
async def stream_ollama(request: Request, messages, model, options=None):
    payload = {
        "model": model,
        "messages": messages,
        "stream": True
    }

    if options:
        payload["options"] = options

    try:
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream(
                "POST",
                config.OLLAMA_CHAT_URL,
                json=payload
            ) as response:

                response.raise_for_status()

                async for line in response.aiter_lines():
                    if await request.is_disconnected():
                        log(
                            "Client disconnected — stopping Ollama stream",
                            "INFO",
                            "CHAT"
                        )
                        break

                    if not line:
                        continue

                    try:
                        data = json.loads(line)

                        if "message" in data:
                            content = data["message"].get("content", "")
                            if content:
                                yield content

                    except json.JSONDecodeError:
                        continue

    except httpx.RequestError as e:
        log(f"HTTPX error: {e}", "ERROR", "CHAT")


# -------------------------
# Chat Endpoint
# -------------------------
@router.post("/chat")
async def chat(req: ChatRequest, request: Request):

    if not req.model:
        return JSONResponse(
            status_code=400,
            content={"error": "No model selected"}
        )

    messages = (req.history or []) + [
        {"role": "user", "content": req.message}
    ]

    log(
        f"model={req.model} messages={len(messages)}",
        "INFO",
        "CHAT"
    )

    return StreamingResponse(
        stream_ollama(
            request,
            messages,
            req.model,
            req.options
        ),
        media_type="text/plain"
    )


# -------------------------
# Models Endpoint
# -------------------------
@router.get("/models")
def list_models():

    try:
        result = subprocess.run(
            [config.OLLAMA_CMD, "list"],
            capture_output=True,
            text=True,
            check=True
        )

        lines = result.stdout.strip().splitlines()
        model_names = [
            line.split()[0]
            for line in lines[1:]
            if line.strip()
        ]

        model_names.sort()

        if model_names:
            return {
                "models": model_names,
                "status": "ok"
            }

        return {
            "models": [],
            "status": "no models found"
        }

    except subprocess.CalledProcessError as e:
        return {
            "models": [],
            "status": "error",
            "error": e.stderr.strip()
        }

    except Exception as e:
        return {
            "models": [],
            "status": "error",
            "error": str(e)
        }


# -------------------------
# Model Info Endpoint
# -------------------------
# Sync endpoint: FastAPI runs it in a threadpool,
# so the subprocess call doesn't block the event loop.
@router.get("/models/{model_name}")
def show_model(model_name: str):

    try:
        result = subprocess.run(
            [config.OLLAMA_CMD, "show", model_name],
            capture_output=True,
            text=True,
            check=True
        )

        return JSONResponse(
            content={"model_info": result.stdout.strip()}
        )

    except subprocess.CalledProcessError as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error fetching model info: {e.stderr.strip()}"
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
