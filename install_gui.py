#!/usr/bin/env python3
"""Small GUI wrapper around install.py (Tkinter, no extra dependencies)."""

from __future__ import annotations

import subprocess
import sys
import threading
from pathlib import Path

import tkinter as tk
from tkinter import messagebox, scrolledtext

ROOT = Path(__file__).resolve().parent


class InstallerWindow:
    def __init__(self) -> None:
        self.root = tk.Tk()
        self.root.title("Tabhaze installer")
        self.root.geometry("640x460")
        self.root.minsize(520, 380)

        tk.Label(
            self.root,
            text="Tabhaze — Firefox helper installer",
            font=("TkDefaultFont", 14, "bold"),
        ).pack(anchor="w", padx=16, pady=(14, 4))
        tk.Label(
            self.root,
            text="Installs Xray and the native messaging host. No administrator rights required.",
            wraplength=580,
            justify="left",
        ).pack(anchor="w", padx=16)

        self.autostart = tk.BooleanVar(value=False)
        tk.Checkbutton(
            self.root,
            text="Start Xray when the system starts",
            variable=self.autostart,
        ).pack(anchor="w", padx=16, pady=8)

        self.button = tk.Button(self.root, text="Install", command=self.install, width=18)
        self.button.pack(anchor="w", padx=16)

        self.log = scrolledtext.ScrolledText(self.root, height=16, state="disabled")
        self.log.pack(fill="both", expand=True, padx=16, pady=12)

    def append(self, text: str) -> None:
        self.log.configure(state="normal")
        self.log.insert("end", text)
        self.log.see("end")
        self.log.configure(state="disabled")

    def stream(self, process: subprocess.Popen[str]) -> None:
        assert process.stdout is not None
        for line in process.stdout:
            self.root.after(0, self.append, line)
        code = process.wait()
        self.root.after(0, self.finished, code)

    def finished(self, code: int) -> None:
        self.button.configure(state="normal")
        if code == 0:
            messagebox.showinfo("Tabhaze", "Готово. Теперь загрузите extension/manifest.json в about:debugging.")
        else:
            messagebox.showerror("Tabhaze", "Установка завершилась с ошибкой. Смотрите лог в окне.")

    def install(self) -> None:
        self.button.configure(state="disabled")
        self.append("==> Запускаю установку…\n")
        command = [sys.executable, str(ROOT / "install.py")]
        if self.autostart.get():
            command.append("--autostart")
        process = subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        threading.Thread(target=self.stream, args=(process,), daemon=True).start()

    def run(self) -> None:
        self.root.mainloop()


if __name__ == "__main__":
    InstallerWindow().run()
