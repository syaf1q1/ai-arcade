"""AI Arcade launcher for the Player build (no Python, Node or Docker needed on the player's computer).

- First run: a settings window asks for the model key (required, with a Test key button) and an optional email +
  app password for "Forgot password". Saved only in the player's own data folder, never in the install folder.
- Starts the four game services and the web page on 127.0.0.1, waits until they answer, opens the browser.
- Closing the launcher window stops everything (on Windows the children are also tied to a job object, so they stop
  even if the launcher is killed; on Linux they get SIGTERM when it dies).
"""
import json
import os
import secrets
import socket
import subprocess
import sys
import threading
import time
import tkinter as tk
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path
from tkinter import messagebox, ttk

APP = "AI Arcade"
BUNDLE = Path(__file__).resolve().parent.parent  # <install dir>/launcher/launcher.py
WEB_URL = "http://localhost:3100"
PORTS = {"mystery": 8301, "kitchen": 8302, "quiz": 8303, "gateway": 8300, "web": 3100}
PROVIDERS = {
    "OpenAI": {"id": "openai", "base": "https://api.openai.com/v1"},
    "Google Gemini": {"id": "gemini", "base": ""},
}
WINDOWS = sys.platform == "win32"


# ---------- where the player's own files live (kept when the game is updated or reinstalled) ----------
def data_dir():
    if WINDOWS:
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / APP
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support" / APP
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share")) / "ai-arcade"
    base.mkdir(parents=True, exist_ok=True)
    return base


SETTINGS = data_dir() / "settings.json"


def load_settings():
    try:
        return json.loads(SETTINGS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_settings(values):
    values.setdefault("JWT_SECRET", secrets.token_urlsafe(48))
    values.setdefault("INTERNAL_SECRET", secrets.token_urlsafe(48))
    tmp = SETTINGS.with_suffix(".tmp")
    tmp.write_text(json.dumps(values, indent=2), encoding="utf-8")
    if not WINDOWS:
        os.chmod(tmp, 0o600)  # the key is readable by this user only
    tmp.replace(SETTINGS)


# ---------- the model key check ----------
def test_key(provider, key, base=""):
    """Returns (ok, message, model names). Calls the provider's own model list with the key in a header."""
    if provider == "gemini":
        url, headers = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {"x-goog-api-key": key}
    else:
        url, headers = (base or "https://api.openai.com/v1").rstrip("/") + "/models", {"Authorization": f"Bearer {key}"}
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=15) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return False, ("The key was refused." if e.code in (401, 403) else f"The provider answered {e.code}."), []
    except (urllib.error.URLError, TimeoutError, OSError):
        return False, "Could not reach the provider. Check your internet connection.", []
    if provider == "gemini":
        names = [m.get("name", "").removeprefix("models/") for m in data.get("models", [])
                 if "generateContent" in m.get("supportedGenerationMethods", [])]
    else:
        names = [m.get("id", "") for m in data.get("data", [])]
    names = sorted(n for n in names if n)
    return True, f"The key works ({len(names)} models available).", names


# ---------- settings window ----------
class SettingsWindow(tk.Toplevel):
    def __init__(self, master, current, first_run):
        super().__init__(master)
        self.title(f"{APP} settings")
        self.resizable(False, False)
        self.result = None
        self.tested = bool(current.get("LLM_API_KEY")) and not first_run
        pad = {"padx": 10, "pady": 4}
        f = ttk.Frame(self, padding=14)
        f.grid()
        intro = ("Welcome! AI Arcade needs a key for an AI model service. It is saved only on this computer."
                 if first_run else "Change the AI model or the password-reset email.")
        ttk.Label(f, text=intro, wraplength=440).grid(row=0, column=0, columnspan=3, sticky="w", **pad)

        ttk.Label(f, text="AI provider").grid(row=1, column=0, sticky="w", **pad)
        names = list(PROVIDERS)
        now = next((n for n, p in PROVIDERS.items() if p["id"] == current.get("LLM_PROVIDER")), names[0])
        self.provider = tk.StringVar(value=now)
        ttk.Combobox(f, textvariable=self.provider, values=names, state="readonly", width=38).grid(row=1, column=1, columnspan=2, sticky="w", **pad)
        self.provider.trace_add("write", lambda *_: self._untested())

        ttk.Label(f, text="API key (required)").grid(row=2, column=0, sticky="w", **pad)
        self.key = tk.StringVar(value=current.get("LLM_API_KEY", ""))
        ttk.Entry(f, textvariable=self.key, show="•", width=40).grid(row=2, column=1, sticky="w", **pad)
        ttk.Button(f, text="Test key", command=self._test).grid(row=2, column=2, **pad)
        self.key.trace_add("write", lambda *_: self._untested())

        ttk.Label(f, text="Model").grid(row=3, column=0, sticky="w", **pad)
        self.model = tk.StringVar(value=current.get("LLM_MODEL", ""))
        self.model_box = ttk.Combobox(f, textvariable=self.model, width=38)
        self.model_box.grid(row=3, column=1, columnspan=2, sticky="w", **pad)

        self.status = ttk.Label(f, text="Press Test key, then pick a model from the list.", foreground="#555", wraplength=440)
        self.status.grid(row=4, column=0, columnspan=3, sticky="w", **pad)

        ttk.Separator(f).grid(row=5, column=0, columnspan=3, sticky="ew", pady=8)
        ttk.Label(f, text="Optional: send \"Forgot password\" emails from a Gmail account (needs a Google app password). "
                          "Leave empty and password reset is off.", wraplength=440).grid(row=6, column=0, columnspan=3, sticky="w", **pad)
        ttk.Label(f, text="Gmail address").grid(row=7, column=0, sticky="w", **pad)
        self.mail = tk.StringVar(value=current.get("SMTP_USER", ""))
        ttk.Entry(f, textvariable=self.mail, width=40).grid(row=7, column=1, columnspan=2, sticky="w", **pad)
        ttk.Label(f, text="App password").grid(row=8, column=0, sticky="w", **pad)
        self.mail_pw = tk.StringVar(value=current.get("SMTP_PASSWORD", ""))
        ttk.Entry(f, textvariable=self.mail_pw, show="•", width=40).grid(row=8, column=1, columnspan=2, sticky="w", **pad)

        row = ttk.Frame(f)
        row.grid(row=9, column=0, columnspan=3, sticky="e", pady=(12, 0))
        ttk.Button(row, text="Cancel", command=self.destroy).pack(side="right", padx=4)
        ttk.Button(row, text="Save", command=self._save).pack(side="right", padx=4)
        self.grab_set()

    def _untested(self):
        self.tested = False

    def _test(self):
        p = PROVIDERS[self.provider.get()]
        self.status.config(text="Testing the key…", foreground="#555")
        key, box = self.key.get().strip(), []  # the check runs off the window thread, so the window does not freeze
        threading.Thread(target=lambda: box.append(test_key(p["id"], key, p["base"])), daemon=True).start()

        def wait():
            if not box:
                return self.after(150, wait)
            self._tested(*box[0])
        wait()

    def _tested(self, ok, msg, models):
        self.tested = ok
        self.status.config(text=msg + (" Pick a model below." if ok else ""), foreground="#1b7a3a" if ok else "#b00020")
        if ok:
            self.model_box["values"] = models
            if self.model.get() not in models and models:
                self.model.set(models[0])

    def _save(self):
        if not self.key.get().strip():
            return messagebox.showerror(APP, "An API key is required.", parent=self)
        if not self.tested:
            return messagebox.showerror(APP, "Press Test key first, so we know the key works.", parent=self)
        if not self.model.get().strip():
            return messagebox.showerror(APP, "Pick a model.", parent=self)
        if bool(self.mail.get().strip()) != bool(self.mail_pw.get().strip()):
            return messagebox.showerror(APP, "For password-reset email, fill in both the Gmail address and the app password, or neither.", parent=self)
        p = PROVIDERS[self.provider.get()]
        self.result = {"LLM_PROVIDER": p["id"], "LLM_BASE_URL": p["base"], "LLM_API_KEY": self.key.get().strip(),
                       "LLM_MODEL": self.model.get().strip(), "SMTP_USER": self.mail.get().strip(),
                       "SMTP_PASSWORD": self.mail_pw.get().strip()}
        self.destroy()


# ---------- running the games ----------
def port_busy(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", port)) == 0


class Job:
    """Windows: put children in a job object that kills them when the launcher goes away."""
    def __init__(self):
        self.handle = None
        if not WINDOWS:
            return
        import ctypes
        from ctypes import wintypes
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        self.k32 = k32
        self.handle = k32.CreateJobObjectW(None, None)

        class BASIC(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerJobUserTimeLimit", ctypes.c_int64),
                        ("LimitFlags", wintypes.DWORD), ("MinimumWorkingSetSize", ctypes.c_size_t),
                        ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", wintypes.DWORD),
                        ("Affinity", ctypes.c_size_t), ("PriorityClass", wintypes.DWORD), ("SchedulingClass", wintypes.DWORD)]

        class IO(ctypes.Structure):
            _fields_ = [(n, ctypes.c_uint64) for n in ("r", "w", "o", "rb", "wb", "ob")]

        class EXT(ctypes.Structure):
            _fields_ = [("Basic", BASIC), ("Io", IO), ("ProcessMemoryLimit", ctypes.c_size_t),
                        ("JobMemoryLimit", ctypes.c_size_t), ("PeakProcessMemoryUsed", ctypes.c_size_t),
                        ("PeakJobMemoryUsed", ctypes.c_size_t)]

        info = EXT()
        info.Basic.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        k32.SetInformationJobObject(self.handle, 9, ctypes.byref(info), ctypes.sizeof(info))

    def add(self, proc):
        if self.handle:
            self.k32.AssignProcessToJobObject(self.handle, int(proc._handle))


def _die_with_parent():  # Linux: SIGTERM to the child when the launcher dies
    try:
        import ctypes
        import signal
        ctypes.CDLL("libc.so.6").prctl(1, signal.SIGTERM)
    except Exception:
        pass


class Arcade:
    def __init__(self):
        self.procs = []
        self.job = Job()
        self.logs = data_dir() / "logs"
        self.logs.mkdir(exist_ok=True)

    def python(self):
        exe = BUNDLE / "python" / ("python.exe" if WINDOWS else "bin/python3")
        return str(exe if exe.exists() else sys.executable)

    def node(self):
        exe = BUNDLE / "node" / ("node.exe" if WINDOWS else "bin/node")
        return str(exe)

    def env(self, s):
        env = {k: v for k, v in os.environ.items()
               if not k.startswith(("LLM_", "SMTP_", "NUXT_", "NITRO_")) and k not in ("REDIS_URL", "DATABASE_URL", "PYTHONPATH", "PYTHONHOME")}
        data = data_dir() / "games"
        db = data / "gateway"
        db.mkdir(parents=True, exist_ok=True)
        env.update({
            "ARCADE_SKIP_DOTENV": "1", "ARCADE_DATA_DIR": str(data), "PYTHONUTF8": "1", "PYTHONDONTWRITEBYTECODE": "1",
            "DATABASE_URL": "sqlite:///" + (db / "arcade.db").as_posix(), "REDIS_URL": "",
            "LLM_PROVIDER": s["LLM_PROVIDER"], "LLM_MODEL": s["LLM_MODEL"], "LLM_API_KEY": s["LLM_API_KEY"],
            "LLM_BASE_URL": s.get("LLM_BASE_URL", ""), "JWT_SECRET": s["JWT_SECRET"], "INTERNAL_SECRET": s["INTERNAL_SECRET"],
            "SITE_URL": WEB_URL, "ALLOWED_ORIGINS": f"{WEB_URL},http://127.0.0.1:3100", "COOKIE_SECURE": "0",
            "BIND_HOST": "127.0.0.1", "RECORD_CALLS": "0", "API_DOCS": "false",
            "SMTP_HOST": "smtp.gmail.com" if s.get("SMTP_USER") else "", "SMTP_PORT": "587",
            "SMTP_USER": s.get("SMTP_USER", ""), "SMTP_PASSWORD": s.get("SMTP_PASSWORD", ""), "SMTP_FROM": s.get("SMTP_USER", ""),
            # the web page server (Nuxt / Nitro)
            "NITRO_HOST": "127.0.0.1", "NITRO_PORT": "3100", "NUXT_GATEWAY_URL": "http://127.0.0.1:8300",
        })
        return env

    def spawn(self, name, args, env):
        log = open(self.logs / f"{name}.log", "w", encoding="utf-8", errors="replace")
        kw = {"creationflags": 0x08000000} if WINDOWS else {"preexec_fn": _die_with_parent}  # CREATE_NO_WINDOW
        p = subprocess.Popen(args, env=env, cwd=str(BUNDLE), stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, **kw)
        self.job.add(p)
        self.procs.append(p)

    def start(self, s):
        busy = [f"{n} ({p})" for n, p in PORTS.items() if port_busy(p)]
        if busy:
            raise RuntimeError("These ports are already in use: " + ", ".join(busy) +
                               ".\nIs AI Arcade (or the developer build) already running? Close it and try again.")
        env = self.env(s)
        boot = str(BUNDLE / "launcher" / "boot.py")
        for name in ("mystery", "kitchen", "quiz", "gateway"):
            self.spawn(name, [self.python(), "-s", "-X", "utf8", boot, name], env)
        self.spawn("web", [self.node(), str(BUNDLE / "web" / "server" / "index.mjs")], env)
        deadline = time.time() + 180
        while time.time() < deadline:
            dead = [p for p in self.procs if p.poll() is not None]
            if dead:
                raise RuntimeError(f"A part of the arcade stopped while starting. See the logs in {self.logs}.")
            try:
                with urllib.request.urlopen("http://127.0.0.1:3100/api/health", timeout=3) as r:
                    states = json.loads(r.read().decode()).get("services", {})
                    if states and all(v == "up" for v in states.values()):
                        return
            except (urllib.error.URLError, OSError, ValueError):
                pass
            time.sleep(1)
        raise RuntimeError(f"The arcade did not start within 3 minutes. See the logs in {self.logs}.")

    def stop(self):
        for p in self.procs:
            if p.poll() is None:
                p.terminate()
        for p in self.procs:
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()
        self.procs = []


# ---------- main window ----------
class Launcher(tk.Tk):
    def __init__(self):
        if WINDOWS:  # own taskbar entry and icon, instead of Python's
            try:
                import ctypes
                ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("AIArcade.Launcher")
            except Exception:
                pass
        super().__init__()
        self.title(APP)
        self.resizable(False, False)
        try:
            self.iconphoto(True, tk.PhotoImage(file=str(Path(__file__).with_name("icon.png"))))  # all windows
        except tk.TclError:
            pass
        self.arcade = Arcade()
        f = ttk.Frame(self, padding=18)
        f.grid()
        ttk.Label(f, text=APP, font=("Segoe UI", 16, "bold")).grid(row=0, column=0, columnspan=3, sticky="w")
        self.status = ttk.Label(f, text="Starting…", wraplength=380)
        self.status.grid(row=1, column=0, columnspan=3, sticky="w", pady=(6, 12))
        self.open_btn = ttk.Button(f, text="Open the arcade", command=lambda: webbrowser.open(WEB_URL), state="disabled")
        self.open_btn.grid(row=2, column=0, padx=(0, 6))
        ttk.Button(f, text="Settings", command=self.settings).grid(row=2, column=1, padx=6)
        ttk.Button(f, text="Quit", command=self.quit_all).grid(row=2, column=2, padx=(6, 0))
        ttk.Label(f, text="Closing this window stops the games.", foreground="#666").grid(row=3, column=0, columnspan=3, sticky="w", pady=(12, 0))
        self.protocol("WM_DELETE_WINDOW", self.quit_all)
        self.after(100, self.first_start)

    def ask_settings(self, first_run):
        current = load_settings()
        w = SettingsWindow(self, current, first_run)
        self.wait_window(w)
        if w.result:
            save_settings({**current, **w.result})
            return True
        return False

    def first_start(self):
        s = load_settings()
        if not s.get("LLM_API_KEY") and not self.ask_settings(first_run=True):
            self.status.config(text="AI Arcade needs a model key to start. Press Settings to add one.")
            return
        self.boot()

    def boot(self):
        self.status.config(text="Starting the games… (the first start can take a minute)")
        self.open_btn.config(state="disabled")

        def work():
            try:
                self.arcade.start(load_settings())
                self.after(0, self.ready)
            except Exception as e:
                self.arcade.stop()
                self.after(0, lambda: self.status.config(text=str(e)))
        threading.Thread(target=work, daemon=True).start()

    def ready(self):
        self.status.config(text=f"AI Arcade is running at {WEB_URL}")
        self.open_btn.config(state="normal")
        webbrowser.open(WEB_URL)

    def settings(self):
        if self.ask_settings(first_run=False):
            self.arcade.stop()
            self.boot()

    def quit_all(self):
        self.status.config(text="Stopping the games…")
        self.update_idletasks()
        self.arcade.stop()
        self.destroy()


if __name__ == "__main__":
    Launcher().mainloop()
