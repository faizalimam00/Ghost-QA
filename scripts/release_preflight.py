"""Run on your own static build directory before deploying. Exit 1 for review."""
import argparse
import os
import re
from pathlib import Path

PRIVATE_KEY = re.compile(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
ASSIGNMENT = re.compile(rb"""(?i)\b(?:api_secret|client_secret|secret_access_key)\s*["']?\s*[:=]\s*["'][A-Za-z0-9+/=_-]{20,}["']""")

def inspect(directory):
    findings = []
    skipped = 0
    for parent, directories, files in os.walk(directory):
        directories[:] = [name for name in directories if name not in {'.git', 'node_modules'}]
        for name in files:
            path = Path(parent, name)
            relative = path.relative_to(directory)
            if path.is_symlink():
                skipped += 1
                continue
            if name == '.env' or name.startswith('.env.'):
                findings.append((relative, 'Environment file in publish directory'))
                continue
            if path.suffix.lower() not in {'.html', '.js', '.mjs', '.map', '.json', '.txt', '.pem'}:
                continue
            with path.open('rb') as stream:
                data = stream.read(8 * 1024 * 1024 + 1)
            if len(data) > 8 * 1024 * 1024:
                skipped += 1
                continue
            if PRIVATE_KEY.search(data) or ASSIGNMENT.search(data):
                findings.append((relative, 'Potential private credential; inspect locally'))
    return findings, skipped

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('build_directory', type=Path)
    root = parser.parse_args().build_directory
    if not root.is_dir():
        parser.error('Supply the static output directory to be published.')
    findings, skipped = inspect(root)
    for path, message in findings:
        print(f'{str(path)!r}: {message}')
    print(f'{len(findings)} files require review; {skipped} oversized or linked files skipped.')
    raise SystemExit(1 if findings else 2 if skipped else 0)
