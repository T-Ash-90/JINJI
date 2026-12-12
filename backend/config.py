# -------------------------
# Central Configuration
# -------------------------

# FastAPI server
HOST = "127.0.0.1"
PORT = 8000

# Ollama
OLLAMA_HOST = "localhost"
OLLAMA_PORT = 11434
OLLAMA_BASE_URL = f"http://{OLLAMA_HOST}:{OLLAMA_PORT}"
OLLAMA_CHAT_URL = f"{OLLAMA_BASE_URL}/api/chat"
OLLAMA_CMD = "ollama"

# Seconds to wait for Ollama to become ready
OLLAMA_STARTUP_TIMEOUT = 20

# Set to True to view all Ollama logs
DEBUG_OLLAMA = False
