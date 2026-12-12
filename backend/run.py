import subprocess
import signal
import threading
import atexit
import socket
import os
import requests
import time
import uvicorn
import config
from pathlib import Path
from logs import process_log_line, setup_logging, log

ollama_process = None
OLLAMA_PIPE = None
started_ollama = False
uvicorn_server = None
stop_event = threading.Event()
_cleanup_done = False

# Name tag: "I am the backend, my number is X"
PID_FILE = Path.home() / ".cache" / "JINJI" / "backend.pid"


# -------------------------
# Port / orphan helpers
# -------------------------
def port_is_free(host, port):
    probe = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    # Match real-server semantics: TIME_WAIT leftovers from a previous
    # session don't block binding, so they must not count as "busy".
    probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        probe.bind((host, port))
        return True
    except OSError:
        return False
    finally:
        probe.close()

def process_alive(pid):
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True

def is_jinji_backend(pid):
    try:
        r = requests.get(
            f"http://{config.HOST}:{config.PORT}/status",
            timeout=1
        )
        data = r.json()
        return data.get("app") == "JINJI" and data.get("pid") == pid
    except Exception:
        return False

def kill_stale_backend():
    """Remove a leftover JINJI backend identified by the PID file.
    Returns True only if we actually reclaimed the port."""
    try:
        pid = int(PID_FILE.read_text().strip())
    except (OSError, ValueError):
        return False

    if not process_alive(pid):
        # Died before cleaning up — just remove the name tag
        PID_FILE.unlink(missing_ok=True)
        return False

    if not is_jinji_backend(pid):
        # Alive, but not verifiably our stale backend — hands off
        return False

    log(f"Stale JINJI backend found (pid {pid}) — removing it", "INFO", "APP")

    try:
        os.kill(pid, signal.SIGTERM)
    except OSError:
        pass

    # Polite window first, then force
    for _ in range(20):
        if port_is_free(config.HOST, config.PORT):
            break
        time.sleep(0.25)

    if not port_is_free(config.HOST, config.PORT) and process_alive(pid):
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass

    # Wait for the OS to hand the port back
    for _ in range(20):
        if port_is_free(config.HOST, config.PORT):
            break
        time.sleep(0.25)

    PID_FILE.unlink(missing_ok=True)
    return True

# -------------------------
# Ollama helpers
# -------------------------
def is_ollama_running():
    try:
        requests.get(config.OLLAMA_BASE_URL, timeout=1)
        return True
    except requests.exceptions.RequestException:
        return False

def start_ollama():
    global OLLAMA_PIPE
    log("Starting Ollama...", "SERVER", "APP")

    if os.name == "nt":  # Windows
        creation_flags = subprocess.CREATE_NEW_PROCESS_GROUP
        process = subprocess.Popen(
            [config.OLLAMA_CMD, "serve"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            creationflags=creation_flags,
        )
    else:  # Unix / macOS
        process = subprocess.Popen(
            [config.OLLAMA_CMD, "serve"],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            start_new_session=True,
        )

    OLLAMA_PIPE = process.stdout
    return process

def wait_for_ollama(timeout=config.OLLAMA_STARTUP_TIMEOUT):
    log("Waiting for Ollama to be ready...", "SERVER", "APP")
    for _ in range(timeout):
        if is_ollama_running():
            log("Ollama is up.", "SERVER", "APP")
            return True
        time.sleep(1)
    log("Ollama failed to start within timeout.", "ERROR", "APP")
    return False

def stream_ollama_output():
    if not OLLAMA_PIPE:
        return
    for raw_line in OLLAMA_PIPE:
        if raw_line:
            process_log_line(raw_line, source="OLLAMA")

# -------------------------
# FastAPI helpers
# -------------------------
def start_fastapi():
    global uvicorn_server
    log("Starting FastAPI server...", "SERVER", "APP")
    server_config = uvicorn.Config(
        "server:app",
        host=config.HOST,
        port=config.PORT,
        reload=False,
    )
    uvicorn_server = uvicorn.Server(server_config)
    threading.Thread(target=uvicorn_server.run, daemon=True).start()

# -------------------------
# Cleanup
# -------------------------
def cleanup():
    global ollama_process, started_ollama, uvicorn_server, _cleanup_done

    if _cleanup_done:
        return
    _cleanup_done = True

    log("Shutting down...", "SERVER", "APP")

    # Stop FastAPI
    if uvicorn_server and uvicorn_server.started:
        log("Stopping FastAPI...", "SERVER", "APP")
        uvicorn_server.should_exit = True

    # Remove our name tag on any clean shutdown
    PID_FILE.unlink(missing_ok=True)

    # Stop Ollama if we started it
    if started_ollama and ollama_process:
        log("Stopping Ollama (owned by this process)...", "SERVER", "APP")
        try:
            if os.name == "nt":  # Windows
                ollama_process.send_signal(signal.CTRL_BREAK_EVENT)
            else:
                # Unix / macOS: kill process group
                os.killpg(os.getpgid(ollama_process.pid), signal.SIGTERM)

            ollama_process.wait(timeout=10)
            log("Ollama stopped.", "SERVER", "APP")
        except subprocess.TimeoutExpired:
            log("Ollama did not stop in time, killing...", "ERROR", "APP")
            ollama_process.kill()
    else:
        log("Ollama was not started by this script, leaving it running.", "INFO", "APP")

# -------------------------
# Signal handling
# -------------------------
def signal_handler(sig, frame):
    log(f"Received signal {sig}, shutting down...", "SERVER", "APP")
    stop_event.set()

signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

atexit.register(cleanup)

# -------------------------
# Main
# -------------------------
if __name__ == "__main__":
    setup_logging()

    # Self-healing pre-flight: if the port is busy, try to
    # reclaim it from a stale JINJI backend before giving up.
    if not port_is_free(config.HOST, config.PORT):
        if not kill_stale_backend():
            log(
                f"Port {config.PORT} in use by another program — "
                "cannot start",
                "ERROR",
                "APP"
            )
            raise SystemExit(1)
        log(f"Port {config.PORT} reclaimed.", "INFO", "APP")

    # Write our name tag
    PID_FILE.parent.mkdir(parents=True, exist_ok=True)
    PID_FILE.write_text(str(os.getpid()))

    try:
        if not is_ollama_running():
            ollama_process = start_ollama()
            started_ollama = True
            threading.Thread(target=stream_ollama_output, daemon=True).start()

            if not wait_for_ollama():
                raise RuntimeError("Ollama failed to start")
        else:
            log("Ollama already running.", "SERVER", "APP")

        start_fastapi()

        while not stop_event.is_set():
            stop_event.wait(timeout=1)

    finally:
        cleanup()
