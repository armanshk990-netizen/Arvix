"""Start Arvix as a desktop app: runs the server and opens it in its own window (no browser tabs).
Run:  python run_arvix.py      (or double-click Arvix.bat)
Needs (optional, once):  pip install pywebview
Without pywebview it falls back to an app-style Edge/Chrome window."""
import os, shutil, socket, subprocess, sys, threading, time, webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ROOT, "backend"))
os.chdir(os.path.join(ROOT, "backend"))
HOST, PORT = "127.0.0.1", 8000
URL = f"http://{HOST}:{PORT}"


def is_up():
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex((HOST, PORT)) == 0


def start_server():
    import uvicorn
    server = uvicorn.Server(uvicorn.Config("main:app", host=HOST, port=PORT, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    for _ in range(100):               # wait up to ~20 s for the server
        if is_up():
            return server
        time.sleep(0.2)
    sys.exit("Arvix server did not start. Check your .env file and run: python run_arvix.py")


def open_window():
    try:
        import webview                  # native window (uses Edge WebView2 on Windows)
        webview.create_window("Arvix", URL, width=1320, height=860, min_size=(420, 600), background_color="#080b13")
        webview.start()
        return True
    except ImportError:
        pass
    for exe in ("msedge", "chrome", "google-chrome", "chromium"):   # app-style window, no tabs or address bar
        path = shutil.which(exe)
        if path:
            subprocess.Popen([path, f"--app={URL}"])
            return False
    webbrowser.open(URL)
    return False


if __name__ == "__main__":
    server = None if is_up() else start_server()
    blocked = open_window()             # True = we waited for the window to close
    if server and not blocked:
        print("Arvix is running at", URL, "- press Ctrl+C here to stop.")
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass
    if server:
        server.should_exit = True
