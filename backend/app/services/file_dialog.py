"""Shows the system's own window for choosing a folder or songs.

A web page is not told where a chosen file is, only what is in it. The server runs on
the same computer, so it can ask instead. The window runs in a program of its own, as
it needs a main thread, and must not bring the server down.
"""

import json
import subprocess
import sys
import threading
from typing import Literal

from app.config import settings

DIALOG_TIMEOUT = 600

_open = threading.Lock()

_SCRIPT = """
import json, sys, tkinter
from tkinter import filedialog
kind, extensions = sys.argv[1], sys.argv[2].split()
try:
    import ctypes
    ctypes.windll.shcore.SetProcessDpiAwareness(1)
except Exception:
    pass
root = tkinter.Tk()
root.withdraw()
root.attributes("-topmost", True)
root.update()
root.focus_force()
if kind == "folder":
    chosen = [filedialog.askdirectory(parent=root, mustexist=True, title="Choose a folder with music")]
else:
    chosen = filedialog.askopenfilenames(
        parent=root, title="Choose songs", filetypes=[("Music", " ".join("*." + e for e in extensions))]
    )
print(json.dumps([str(path) for path in chosen if path]))
"""


class DialogUnavailable(RuntimeError):
    """The window could not be shown, with the reason for the user."""


def choose(kind: Literal["folder", "files"]) -> list[str]:
    """Let the user choose, and wait for it.

    Returns:
        Full paths, or an empty list if the window was closed.

    Raises:
        DialogUnavailable: If no window can be shown, or one is open already.
    """
    if not _open.acquire(blocking=False):
        raise DialogUnavailable("A window for choosing music is already open. It may be behind this one.")
    try:
        result = subprocess.run(
            [sys.executable, "-c", _SCRIPT, kind, " ".join(settings.ALLOWED_EXTENSIONS)],
            capture_output=True,
            timeout=DIALOG_TIMEOUT,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if result.returncode != 0:
            raise DialogUnavailable("The window for choosing music could not be opened.")
        return json.loads(result.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        raise DialogUnavailable("The window for choosing music could not be opened.") from exc
    finally:
        _open.release()
