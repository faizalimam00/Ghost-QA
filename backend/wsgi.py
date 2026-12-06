from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app import create_app

app = create_app()

if __name__ == "__main__":
    is_debug = os.environ.get("FLASK_ENV") == "development" and os.environ.get("FLASK_DEBUG") == "1"
    app.run(host="127.0.0.1", port=5050, debug=is_debug)
