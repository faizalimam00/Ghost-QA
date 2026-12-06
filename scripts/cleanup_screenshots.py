from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "backend"))

from app.services.retention import cleanup_expired_screenshots

if __name__ == "__main__":
    removed = cleanup_expired_screenshots()
    print(f"Removed {removed} expired screenshot(s).")
