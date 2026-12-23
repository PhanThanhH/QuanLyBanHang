"""PyInstaller entry point. Uses an absolute import so the frozen app has a
proper package context (relative imports inside netadmin/ then work)."""

import sys

from netadmin.gui import main

if __name__ == "__main__":
    sys.exit(main())
