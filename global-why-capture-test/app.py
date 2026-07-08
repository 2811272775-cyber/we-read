import ctypes
import json
import time
import tkinter as tk
from datetime import datetime, timezone
from pathlib import Path
from tkinter import messagebox, ttk


APP_DIR = Path(__file__).resolve().parent
NOTES_FILE = APP_DIR / "notes.json"

VK_SHIFT = 0x10
VK_CONTROL = 0x11
VK_MENU = 0x12
VK_C = 0x43
VK_Y = 0x59
KEYEVENTF_KEYUP = 0x0002

USER32 = ctypes.windll.user32 if hasattr(ctypes, "windll") else None


KIND_OPTIONS = [
    "方法句",
    "案例句",
    "判断句",
    "反应句",
    "概念句",
    "问题句",
]


def now_iso():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def load_notes():
    if not NOTES_FILE.exists():
        return []
    try:
        data = json.loads(NOTES_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    return data if isinstance(data, list) else []


def save_notes(notes):
    NOTES_FILE.write_text(json.dumps(notes, ensure_ascii=False, indent=2), encoding="utf-8")


def split_tags(text):
    raw = text.replace("，", ",").replace("、", ",").replace("#", ",").replace(" ", ",")
    return [item.strip() for item in raw.split(",") if item.strip()]


def get_active_window_title():
    if not USER32:
        return ""
    hwnd = USER32.GetForegroundWindow()
    if not hwnd:
        return ""
    length = USER32.GetWindowTextLengthW(hwnd)
    buffer = ctypes.create_unicode_buffer(length + 1)
    USER32.GetWindowTextW(hwnd, buffer, length + 1)
    return buffer.value.strip()


def is_key_pressed(vk):
    if not USER32:
        return False
    return bool(USER32.GetAsyncKeyState(vk) & 0x8000)


def tap_ctrl_c():
    if not USER32:
        return
    USER32.keybd_event(VK_CONTROL, 0, 0, 0)
    USER32.keybd_event(VK_C, 0, 0, 0)
    USER32.keybd_event(VK_C, 0, KEYEVENTF_KEYUP, 0)
    USER32.keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, 0)


class GlobalCaptureApp:
    def __init__(self):
        self.root = tk.Tk()
        self.root.title("全局划线理由测试器")
        self.root.geometry("520x620")
        self.root.minsize(460, 520)
        self.root.protocol("WM_DELETE_WINDOW", self.hide_window)

        self.hotkey_down = False
        self.source_title = ""
        self.status_var = tk.StringVar(value="正在监听 Alt+Shift+Y。先在阅读 App 里选中文字，再按快捷键。")
        self.kind_var = tk.StringVar(value=KIND_OPTIONS[0])
        self.tags_var = tk.StringVar()
        self.use_var = tk.StringVar()

        self.build_ui()
        self.root.after(120, self.poll_hotkey)

    def build_ui(self):
        pad = {"padx": 14, "pady": 6}

        header = ttk.Label(
            self.root,
            text="App 兼容性测试：复制选中文字，再补一句理由",
            font=("", 12, "bold"),
            wraplength=480,
        )
        header.pack(anchor="w", **pad)

        status = ttk.Label(self.root, textvariable=self.status_var, wraplength=480)
        status.pack(anchor="w", **pad)

        toolbar = ttk.Frame(self.root)
        toolbar.pack(fill="x", padx=14, pady=4)
        ttk.Button(toolbar, text="读取剪贴板", command=self.capture_clipboard_only).pack(side="left")
        ttk.Button(toolbar, text="隐藏窗口", command=self.hide_window).pack(side="left", padx=8)

        ttk.Label(self.root, text="划线原文").pack(anchor="w", **pad)
        self.quote_text = tk.Text(self.root, height=7, wrap="word")
        self.quote_text.pack(fill="both", expand=False, padx=14)

        ttk.Label(self.root, text="理由 / 可转化方向").pack(anchor="w", **pad)
        self.reason_text = tk.Text(self.root, height=7, wrap="word")
        self.reason_text.pack(fill="both", expand=True, padx=14)

        meta = ttk.Frame(self.root)
        meta.pack(fill="x", padx=14, pady=8)
        meta.columnconfigure(1, weight=1)
        ttk.Label(meta, text="记录类型").grid(row=0, column=0, sticky="w", pady=4)
        ttk.Combobox(meta, textvariable=self.kind_var, values=KIND_OPTIONS, state="readonly").grid(
            row=0, column=1, sticky="ew", pady=4
        )
        ttk.Label(meta, text="标签").grid(row=1, column=0, sticky="w", pady=4)
        ttk.Entry(meta, textvariable=self.tags_var).grid(row=1, column=1, sticky="ew", pady=4)
        ttk.Label(meta, text="作品集用途").grid(row=2, column=0, sticky="w", pady=4)
        ttk.Entry(meta, textvariable=self.use_var).grid(row=2, column=1, sticky="ew", pady=4)

        actions = ttk.Frame(self.root)
        actions.pack(fill="x", padx=14, pady=12)
        ttk.Button(actions, text="保存", command=self.save_current_note).pack(side="right")
        ttk.Button(actions, text="清空", command=self.clear_form).pack(side="right", padx=8)

    def read_clipboard(self):
        try:
            return self.root.clipboard_get().strip()
        except tk.TclError:
            return ""

    def set_text(self, widget, value):
        widget.delete("1.0", "end")
        widget.insert("1.0", value)

    def show_window(self):
        self.root.deiconify()
        self.root.lift()
        self.root.attributes("-topmost", True)
        self.root.after(350, lambda: self.root.attributes("-topmost", False))

    def hide_window(self):
        self.root.withdraw()

    def capture_clipboard_only(self):
        text = self.read_clipboard()
        self.source_title = get_active_window_title()
        self.open_editor(text, "已读取剪贴板。")

    def capture_from_selection(self):
        self.source_title = get_active_window_title()
        before = self.read_clipboard()
        tap_ctrl_c()
        time.sleep(0.18)
        text = self.read_clipboard()
        hint = "已尝试复制当前选中文字。"
        if not text:
            hint = "没有读到文字。可以先手动 Ctrl+C，再点“读取剪贴板”。"
        elif text == before:
            hint = "读到剪贴板文字；如果不是刚才选中的句子，请先手动 Ctrl+C 再试。"
        self.open_editor(text, hint)

    def open_editor(self, quote, hint):
        self.set_text(self.quote_text, quote)
        self.set_text(self.reason_text, "")
        self.status_var.set(f"{hint} 来源窗口：{self.source_title or '未知窗口'}")
        self.show_window()
        self.reason_text.focus_set()

    def clear_form(self):
        self.set_text(self.quote_text, "")
        self.set_text(self.reason_text, "")
        self.tags_var.set("")
        self.use_var.set("")

    def save_current_note(self):
        quote = self.quote_text.get("1.0", "end").strip()
        reason = self.reason_text.get("1.0", "end").strip()
        if not quote:
            messagebox.showwarning("还没有原文", "先捕捉或粘贴一段划线原文。")
            return
        if not reason:
            messagebox.showwarning("还没有理由", "给这条划线补一句理由，再保存。")
            self.reason_text.focus_set()
            return
        note = {
            "id": f"{int(time.time() * 1000)}",
            "quote": quote,
            "reason": reason,
            "kind": self.kind_var.get(),
            "tags": split_tags(self.tags_var.get()),
            "tagGroups": [],
            "portfolioUse": self.use_var.get().strip(),
            "bookTitle": "",
            "chapterTitle": "",
            "pageTitle": self.source_title,
            "url": "",
            "source": "global-capture-test",
            "createdAt": now_iso(),
        }
        notes = load_notes()
        notes.insert(0, note)
        save_notes(notes)
        self.status_var.set(f"已保存到 {NOTES_FILE}")
        self.clear_form()
        self.hide_window()

    def poll_hotkey(self):
        down = is_key_pressed(VK_MENU) and is_key_pressed(VK_SHIFT) and is_key_pressed(VK_Y)
        if down and not self.hotkey_down:
            self.capture_from_selection()
        self.hotkey_down = down
        self.root.after(90, self.poll_hotkey)

    def run(self):
        self.root.mainloop()


if __name__ == "__main__":
    GlobalCaptureApp().run()
