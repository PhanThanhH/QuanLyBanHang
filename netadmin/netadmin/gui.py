"""Graphical interface for netadmin (Tkinter).

Runs on any desktop Python that includes Tk (the standard python.org installer
on Windows and macOS does). Launch with::

    python -m netadmin.gui

or double-click ``run-gui.bat`` (Windows). The GUI is a thin shell over
:mod:`netadmin.core`; all device communication goes through the same tested
engines as the CLI, and **dry-run is the default** -- you must press the Apply
button (and confirm) to send anything to a device.
"""

from __future__ import annotations

import sys
import threading
from pathlib import Path
from typing import Dict, Optional

try:
    import tkinter as tk
    from tkinter import messagebox, ttk
except Exception as exc:  # pragma: no cover - platform without Tk
    raise SystemExit(
        "Tkinter is not available in this Python. On Windows/macOS use the "
        "python.org installer (Tk is included); on Linux install 'python3-tk'."
    ) from exc

from .core import Credentials, load_profiles, run
from .core.profile import Profile
from .gui_support import (
    collect_variables,
    mask_secret_label,
    ordered_variable_fields,
    parse_port,
    result_to_lines,
)
from .paths import default_profile_dir

DEFAULT_PROFILE_DIR = default_profile_dir()


class NetAdminGUI:
    def __init__(self, root: "tk.Tk", profile_dir: Path = DEFAULT_PROFILE_DIR) -> None:
        self.root = root
        self.profile_dir = profile_dir
        self.profiles: Dict[str, Profile] = load_profiles(profile_dir)
        self.var_entries: Dict[str, tk.StringVar] = {}

        root.title("netadmin — Quản trị thiết bị mạng LAN")
        root.geometry("760x640")
        root.minsize(680, 560)
        self._set_window_icon()

        self._build_connection_frame()
        self._build_variables_frame()
        self._build_actions_frame()
        self._build_output_frame()

        if self.profiles:
            self.profile_combo.current(0)
            self._on_profile_change()

    def _set_window_icon(self) -> None:
        """Best-effort window/taskbar icon; silently ignored if unavailable."""
        from .paths import asset_path

        ico = asset_path("netadmin.ico")
        try:
            if ico.exists():
                self.root.iconbitmap(str(ico))  # Windows .ico
                return
        except Exception:
            pass
        try:  # cross-platform fallback via PNG
            png = asset_path("netadmin-icon.png")
            if png.exists():
                self._icon_img = tk.PhotoImage(file=str(png))
                self.root.iconphoto(True, self._icon_img)
        except Exception:
            pass

    # -- layout ---------------------------------------------------------
    def _build_connection_frame(self) -> None:
        f = ttk.LabelFrame(self.root, text="Kết nối thiết bị", padding=10)
        f.pack(fill="x", padx=10, pady=(10, 5))

        ttk.Label(f, text="Dòng thiết bị (profile):").grid(row=0, column=0, sticky="w")
        self.profile_combo = ttk.Combobox(
            f, state="readonly", values=list(self.profiles.keys()), width=32
        )
        self.profile_combo.grid(row=0, column=1, sticky="w", padx=5, pady=3)
        self.profile_combo.bind("<<ComboboxSelected>>", lambda e: self._on_profile_change())

        ttk.Label(f, text="Thao tác:").grid(row=0, column=2, sticky="w", padx=(15, 0))
        self.op_combo = ttk.Combobox(f, state="readonly", width=24)
        self.op_combo.grid(row=0, column=3, sticky="w", padx=5)
        self.op_combo.bind("<<ComboboxSelected>>", lambda e: self._refresh_variable_fields())

        ttk.Label(f, text="Host / IP:").grid(row=1, column=0, sticky="w")
        self.host_var = tk.StringVar()
        ttk.Entry(f, textvariable=self.host_var, width=34).grid(row=1, column=1, sticky="w", padx=5, pady=3)

        ttk.Label(f, text="Port:").grid(row=1, column=2, sticky="w", padx=(15, 0))
        self.port_var = tk.StringVar()
        ttk.Entry(f, textvariable=self.port_var, width=10).grid(row=1, column=3, sticky="w", padx=5)

        ttk.Label(f, text="Tài khoản:").grid(row=2, column=0, sticky="w")
        self.user_var = tk.StringVar()
        ttk.Entry(f, textvariable=self.user_var, width=34).grid(row=2, column=1, sticky="w", padx=5, pady=3)

        ttk.Label(f, text="Mật khẩu:").grid(row=2, column=2, sticky="w", padx=(15, 0))
        self.pass_var = tk.StringVar()
        ttk.Entry(f, textvariable=self.pass_var, width=20, show="•").grid(row=2, column=3, sticky="w", padx=5)

        self.desc_label = ttk.Label(f, text="", foreground="#555", wraplength=720)
        self.desc_label.grid(row=3, column=0, columnspan=4, sticky="w", pady=(6, 0))

    def _build_variables_frame(self) -> None:
        self.vars_frame = ttk.LabelFrame(self.root, text="Thông số (SSID, mật khẩu Wi-Fi…)", padding=10)
        self.vars_frame.pack(fill="x", padx=10, pady=5)

    def _build_actions_frame(self) -> None:
        f = ttk.Frame(self.root)
        f.pack(fill="x", padx=10, pady=5)
        self.preview_btn = ttk.Button(f, text="🔍  Xem trước (Dry-run)", command=self._preview)
        self.preview_btn.pack(side="left")
        self.apply_btn = ttk.Button(f, text="⚡  Thực thi (Apply)", command=self._apply)
        self.apply_btn.pack(side="left", padx=8)
        self.status_var = tk.StringVar(value="Sẵn sàng.")
        ttk.Label(f, textvariable=self.status_var, foreground="#2a6").pack(side="left", padx=12)

    def _build_output_frame(self) -> None:
        f = ttk.LabelFrame(self.root, text="Kết quả", padding=6)
        f.pack(fill="both", expand=True, padx=10, pady=(5, 10))
        self.output = tk.Text(f, wrap="none", font=("Consolas", 10), height=16)
        self.output.pack(side="left", fill="both", expand=True)
        sb = ttk.Scrollbar(f, command=self.output.yview)
        sb.pack(side="right", fill="y")
        self.output.config(yscrollcommand=sb.set, state="disabled")

    # -- data flow ------------------------------------------------------
    def _current_profile(self) -> Optional[Profile]:
        name = self.profile_combo.get()
        return self.profiles.get(name)

    def _on_profile_change(self) -> None:
        profile = self._current_profile()
        if not profile:
            return
        self.op_combo["values"] = list(profile.operations.keys())
        if profile.operations:
            self.op_combo.current(0)
        conn = profile.connection
        self.host_var.set(conn.get("host") or conn.get("base_url", ""))
        self.port_var.set(str(conn.get("port", "")) if conn.get("port") else "")
        self.user_var.set(conn.get("username", ""))
        self.desc_label.config(text=profile.description)
        self._refresh_variable_fields()

    def _refresh_variable_fields(self) -> None:
        for child in self.vars_frame.winfo_children():
            child.destroy()
        self.var_entries.clear()
        profile = self._current_profile()
        if not profile:
            return
        op = profile.operations.get(self.op_combo.get())
        specs = ordered_variable_fields(profile, op)
        if not specs:
            ttk.Label(self.vars_frame, text="(Thao tác này không cần thông số nhập.)",
                      foreground="#777").grid(row=0, column=0, sticky="w")
            return
        for i, spec in enumerate(specs):
            ttk.Label(self.vars_frame, text=mask_secret_label(spec)).grid(
                row=i, column=0, sticky="w", pady=2)
            var = tk.StringVar(value="" if spec.default is None else str(spec.default))
            if spec.choices:
                widget = ttk.Combobox(self.vars_frame, textvariable=var, width=34,
                                      state="readonly", values=[str(c) for c in spec.choices])
            else:
                widget = ttk.Entry(self.vars_frame, textvariable=var, width=36,
                                   show="•" if spec.secret else "")
            widget.grid(row=i, column=1, sticky="w", padx=8)
            self.var_entries[spec.name] = var

    # -- run ------------------------------------------------------------
    def _gather(self):
        profile = self._current_profile()
        if not profile:
            raise ValueError("Chưa chọn profile.")
        op_name = self.op_combo.get()
        if not op_name:
            raise ValueError("Chưa chọn thao tác.")
        port = parse_port(self.port_var.get())
        variables = collect_variables({k: v.get() for k, v in self.var_entries.items()})
        creds = Credentials(username=self.user_var.get(), password=self.pass_var.get() or None)
        host = self.host_var.get().strip() or None
        return profile, op_name, host, port, creds, variables

    def _preview(self) -> None:
        self._execute(dry_run=True)

    def _apply(self) -> None:
        profile = self._current_profile()
        op = self.op_combo.get()
        if not messagebox.askyesno(
            "Xác nhận thực thi",
            f"Gửi thao tác '{op}' xuống thiết bị {self.host_var.get()} ?\n\n"
            "Hành động này sẽ THAY ĐỔI cấu hình thiết bị.",
        ):
            return
        self._execute(dry_run=False)

    def _execute(self, dry_run: bool) -> None:
        try:
            profile, op_name, host, port, creds, variables = self._gather()
        except Exception as exc:
            messagebox.showerror("Thiếu thông tin", str(exc))
            return

        self.preview_btn.config(state="disabled")
        self.apply_btn.config(state="disabled")
        self.status_var.set("Đang chạy…")

        def worker():
            try:
                result = run(profile, op_name, host=host, port=port,
                             credentials=creds, variables=variables, dry_run=dry_run)
                lines = result_to_lines(result)
                ok = result.ok
            except Exception as exc:
                lines = [f"Lỗi: {exc}"]
                ok = False
            self.root.after(0, lambda: self._show_result(lines, ok, dry_run))

        threading.Thread(target=worker, daemon=True).start()

    def _show_result(self, lines, ok: bool, dry_run: bool) -> None:
        self.output.config(state="normal")
        self.output.delete("1.0", "end")
        self.output.insert("1.0", "\n".join(lines))
        self.output.config(state="disabled")
        self.preview_btn.config(state="normal")
        self.apply_btn.config(state="normal")
        mode = "Xem trước" if dry_run else "Thực thi"
        self.status_var.set(f"{mode}: {'OK' if ok else 'THẤT BẠI'}")


def main() -> int:
    # Headless self-check (used to verify a packaged build without a display):
    # load profiles via the frozen-aware path and report, then exit.
    if "--selftest" in sys.argv:
        profiles = load_profiles(DEFAULT_PROFILE_DIR)
        print(f"selftest: profile_dir={DEFAULT_PROFILE_DIR}")
        print(f"selftest: loaded {len(profiles)} profiles: {', '.join(profiles)}")
        return 0 if profiles else 2

    root = tk.Tk()
    try:
        NetAdminGUI(root)
    except Exception as exc:  # pragma: no cover
        messagebox.showerror("Không khởi động được", str(exc))
        return 1
    root.mainloop()
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
