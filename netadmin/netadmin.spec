# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec for netadmin.

Builds a single-file GUI executable (netadmin.exe on Windows) that opens the
graphical interface. The profiles/ folder is bundled as a fallback; at runtime
the app prefers a profiles/ folder placed next to the executable, so users can
add device profiles without rebuilding.

Build:  pyinstaller netadmin.spec    (run on the target OS)
"""

block_cipher = None

a = Analysis(
    ["run_gui.py"],
    pathex=["."],
    binaries=[],
    datas=[
        ("profiles", "profiles"),              # bundled fallback profiles
        ("assets/netadmin.ico", "assets"),     # window icon
        ("assets/netadmin-icon.png", "assets"),
    ],
    hiddenimports=[],
    hookspath=[],
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="netadmin",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,     # windowed app (no console window on Windows)
    icon="assets/netadmin.ico",
    disable_windowed_traceback=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
