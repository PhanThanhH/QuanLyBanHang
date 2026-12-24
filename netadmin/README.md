# netadmin — plugin-based LAN device management

A small, self-contained tool for administering network devices **you own and
have credentials for**, over standard management protocols: **SSH**, **Telnet**,
and **HTTP/REST**.

Each device family is described by a plain JSON *profile*. Adding a new device
is purely additive — drop a JSON file into `profiles/`, no Python changes. The
core library has no hard dependencies; the optional transport libraries are only
needed to actually talk to a device (dry-run and all tests work without them).

## Scope

This tool performs **standard administration** against devices you control:
read status, back up config, set the Wi-Fi SSID/passphrase through the device's
own documented CLI or API, reboot. It supplies your credentials to the device's
normal management interface. It does **not** do anything that circumvents a
device's or network operator's authentication — no identity (MAC/serial)
spoofing, no lock-bypass, no firmware/bootloader tampering. Use it on your own
equipment, or where you have explicit authorization.

## Install

```bash
cd netadmin
pip install -e .            # core + CLI only
pip install -e ".[all]"     # add SSH (paramiko), HTTP (requests), discovery (psutil)
```

Python 3.9+.

## Giao diện đồ hoạ (GUI)

Nếu muốn bấm chuột thay vì gõ lệnh:

- **Windows:** bấm đúp `run-gui.bat` (cần Python 3.9+ từ python.org — đã kèm Tkinter).
- **Mọi nền tảng:** `python -m netadmin.gui`

Cửa sổ cho phép chọn profile + thao tác, nhập host/port/tài khoản/mật khẩu và các
thông số (SSID, mật khẩu Wi-Fi…), rồi **Xem trước (Dry-run)** hoặc **Thực thi
(Apply)**. Apply luôn hỏi xác nhận trước khi gửi xuống thiết bị. GUI chỉ là lớp vỏ
mỏng trên `netadmin.core` — mọi giao tiếp đi qua đúng các engine đã kiểm thử của CLI.

> Linux: cài Tk trước nếu thiếu — `sudo apt install python3-tk`.

## Thao tác có sẵn (profile OpenWrt tham chiếu)

`get_status`, `backup_config`, `set_wifi` (đổi SSID + mật khẩu), `set_channel`
(đổi kênh), `toggle_band` (bật/tắt băng tần), `hide_ssid` (ẩn/hiện SSID),
`set_mac_filter` (lọc MAC), `set_lan_ip` (đổi dải IP LAN), `toggle_dhcp`
(bật/tắt DHCP), `add_port_forward` (chuyển tiếp cổng), `reboot`.

Các dòng khác: sao chép một profile mẫu và dịch các lệnh sang CLI/API của thiết bị
đó. **Không hỗ trợ** đổi MAC/Serial Number (giả mạo danh tính thiết bị) — có chủ đích.

## Đóng gói thành file .exe (Windows)

Để có `netadmin.exe` bấm đúp là chạy, **không cần người dùng cuối cài Python**:

1. Trên một máy **Windows** có Python 3.9+, bấm đúp **`build-exe.bat`**.
2. Nó tự cài PyInstaller + thư viện, rồi tạo **`dist\netadmin.exe`**.
3. Cạnh exe có thư mục `dist\profiles\` — **thêm dòng thiết bị mới = bỏ thêm file
   `.json` vào đó**, không cần build lại.

> `.exe` phải được build trên Windows (không tạo được từ Linux/macOS). Thư mục
> `profiles/` được gói kèm làm bản dự phòng; khi chạy, app ưu tiên `profiles/`
> đặt cạnh exe. Cấu hình đóng gói nằm trong `netadmin.spec`.

## Usage (CLI)

```bash
# Discover LAN interfaces (wired/LAN-like only)
python -m netadmin interfaces --lan-only

# Give your PC a static IP on the device's subnet (dry-run unless --apply)
python -m netadmin static-ip eth0 192.168.1.1
python -m netadmin static-ip eth0 192.168.1.1 --apply     # needs root/admin

# List device profiles and their operations
python -m netadmin profiles -v

# Preview exactly what an operation would send — nothing touches the device
python -m netadmin run --profile generic_openwrt --op set_wifi \
    --host 192.168.1.1 --var ssid="Home" --var wifi_password="supersecret"

# Actually apply it (prompts for the password unless --password is given)
python -m netadmin run --profile generic_openwrt --op set_wifi \
    --host 192.168.1.1 --user root --var ssid="Home" --var wifi_password="supersecret" --apply

# Override the port for a device on a non-standard port
python -m netadmin run --profile legacy_telnet_ap --op get_status \
    --host 192.168.1.1 --port 2323 --user admin --apply
```

**Dry-run is the default** for `run` and `static-ip`. You always see the exact
commands/requests before anything is sent. Add `--apply` to execute.

## Architecture

```
netadmin/
├─ run-gui.bat              # Windows double-click launcher for the GUI
├─ build-exe.bat            # one-click Windows build of netadmin.exe
├─ netadmin.spec            # PyInstaller build config (icon + bundled profiles)
├─ assets/                  # app icon (.ico / .png) + generator script
├─ netadmin/
│  ├─ cli.py                 # argparse CLI (interfaces / static-ip / profiles / run)
│  ├─ gui.py                 # Tkinter graphical interface
│  ├─ gui_support.py         # Tk-free GUI logic (unit-tested)
│  └─ core/
│     ├─ profile.py          # load + validate JSON profiles, safe {name} templating
│     ├─ network_interface.py# NIC discovery (psutil → ip → sysfs), static IP, ping
│     ├─ ssh_engine.py       # SSH transport (paramiko)
│     ├─ telnet_engine.py    # Telnet transport (self-contained client; no telnetlib)
│     ├─ http_api.py         # HTTP/REST transport (requests)
│     ├─ session.py          # picks a transport for a profile and runs an operation
│     └─ result.py           # uniform OperationResult / StepResult
├─ profiles/                 # one JSON file per device family (the "plugins")
└─ tests/                    # 26 unit + dry-run tests, no hardware needed
```

The transport engines share one contract: given a `Profile`, an `Operation`, and
resolved variables, render the steps and (unless `dry_run`) execute them,
returning an `OperationResult`. `session.run()` is the single entry point.

## Profile format

A profile is JSON with `id`, `name`, `transport` (`ssh`|`telnet`|`http`), an
optional `connection` block of defaults, declared `variables`, and named
`operations` built from ordered `steps`.

```json
{
  "id": "generic_openwrt",
  "name": "Generic OpenWrt router (SSH)",
  "transport": "ssh",
  "connection": { "host": "192.168.1.1", "port": 22, "username": "root" },
  "variables": {
    "ssid": { "required": true },
    "wifi_password": { "required": true, "secret": true, "min_length": 8 }
  },
  "operations": {
    "set_wifi": {
      "description": "Set SSID and WPA2 passphrase",
      "steps": [
        { "command": "uci set wireless.@wifi-iface[0].ssid='{ssid}'" },
        { "command": "uci set wireless.@wifi-iface[0].key='{wifi_password}'" },
        { "command": "uci commit wireless" },
        { "command": "wifi reload" }
      ]
    }
  }
}
```

- `{name}` placeholders are filled from `variables`; an unknown placeholder is a
  hard error (no half-rendered commands).
- Steps for `http` use `method` + `path` (+ optional `json` body) instead of
  `command`.
- `expect` on a step marks a substring the output must contain to count as OK.
- **Never** put passwords in a profile — credentials are supplied at runtime.
  (A test enforces this.)

### Add a new device

1. Copy the closest template (`generic_ssh_router.json`, `generic_http_api.json`,
   or `legacy_telnet_ap.json`).
2. Set `id`/`name`/`connection` and translate the operations to your device's
   **documented** CLI or API commands.
3. `python -m netadmin profiles -v` to confirm it loads, then `run ... ` (dry-run)
   to review the rendered commands before applying.

## Tests

```bash
python -m pytest -q      # 30 tests
```

Covers templating, variable validation (including operation-aware required
checks), profile loading, subnet maths, static-IP command generation (per-OS),
Telnet IAC stripping, and full dry-run rendering for all three transports.

`tests/test_integration_live.py` additionally spins up **mock HTTP and Telnet
devices in-process** and drives netadmin against them with `--apply` (real IO,
not dry-run), proving the transport engines actually change device state. No
external network or hardware required (the HTTP test skips if `requests` is not
installed).
