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
        "stream": True,
        "think": True
    }

    if options:
        payload["options"] = options

    yielded = False

    try:
        async with httpx.AsyncClient(timeout=None) as client:
            while True:
                response = await client.send(
                    client.build_request(
                        "POST",
                        config.OLLAMA_CHAT_URL,
                        json=payload
                    ),
                    stream=True
                )

                if response.status_code >= 400:
                    body = (await response.aread()).decode(errors="replace")
                    await response.aclose()

                    # Fallback: model rejected "think" up front
                    if (
                        response.status_code == 400
                        and not yielded
                        and "think" in payload
                    ):
                        log(
                            "Thinking not supported — retrying without it",
                            "INFO",
                            "CHAT"
                        )
                        payload.pop("think")
                        continue

                    log(
                        f"Ollama HTTP {response.status_code}: {body}",
                        "ERROR",
                        "CHAT"
                    )
                    break

                retry_after_error = False

                async for line in response.aiter_lines():
                    if await request.is_disconnected():
                        log(
                            "Client disconnected — stopping Ollama stream",
                            "INFO",
                            "CHAT"
                        )
                        return

                    if not line:
                        continue

                    try:
                        data = json.loads(line)
                    except json.JSONDecodeError:
                        continue

                    if "error" in data:
                        # Fallback: mid-stream "does not support thinking"
                        if (
                            not yielded
                            and "think" in payload
                            and "thinking" in str(data["error"]).lower()
                        ):
                            retry_after_error = True
                            break

                        log(f"Ollama error: {data['error']}", "ERROR", "CHAT")
                        break

                    msg = data.get("message") or {}

                    if msg.get("thinking"):
                        yielded = True
                        yield json.dumps({
                            "type": "thinking",
                            "text": msg["thinking"]
                        }) + "\n"

                    if msg.get("content"):
                        yielded = True
                        yield json.dumps({
                            "type": "content",
                            "text": msg["content"]
                        }) + "\n"

                await response.aclose()

                if retry_after_error:
                    payload.pop("think")
                    continue

                break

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
        media_type="application/x-ndjson"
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
