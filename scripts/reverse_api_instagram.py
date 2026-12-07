#!/usr/bin/env python3
"""
Datara Instagram Intelligence — Reverse API Integration Script
Integrates kalil0321/reverse-api-engineer architecture into Datara.

Usage:
    python scripts/reverse_api_instagram.py --handle natgeo
    python scripts/reverse_api_instagram.py --handles "natgeo,techcrunch,ndtv" --output data/instagram.json
"""

import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "data" / "instagram.json"


def check_rae_cli():
    """Check if reverse-api-engineer CLI is available on the system."""
    try:
        res = subprocess.run(["reverse-api-engineer", "--version"], capture_output=True, text=True)
        return res.returncode == 0, res.stdout.strip()
    except Exception:
        return False, None


def run_node_ingestion(handles):
    """Invoke the Datara Node.js reverse-api-client ingestion pipeline."""
    handles_json = json.dumps(handles)
    node_script = f"""
    const ingest = require('./shared/products/instagram/ingest');
    (async () => {{
        try {{
            const res = await ingest.fetchInstagramCustomHandles({handles_json});
            console.log(JSON.stringify(res));
            process.exit(0);
        }} catch (e) {{
            console.error(e.message);
            process.exit(1);
        }}
    }})();
    """
    res = subprocess.run(
        ["node", "-e", node_script],
        cwd=str(BASE_DIR),
        capture_output=True,
        text=True
    )
    if res.returncode != 0:
        raise RuntimeError(f"Ingestion failed: {res.stderr.strip() or res.stdout.strip()}")
    return json.loads(res.stdout.strip())


def main():
    parser = argparse.ArgumentParser(description="Datara Instagram Reverse API Fetcher")
    parser.add_argument("--handle", type=str, help="Single Instagram handle to fetch and analyze")
    parser.add_argument("--handles", type=str, help="Comma-separated Instagram handles")
    parser.add_argument("--output", type=str, default=str(DATA_FILE), help="Output JSON path")
    args = parser.parse_args()

    handles_list = []
    if args.handles:
        handles_list = [h.strip().lstrip("@") for h in args.handles.split(",") if h.strip()]
    elif args.handle:
        handles_list = [args.handle.strip().lstrip("@")]
    else:
        handles_list = ["natgeo", "techcrunch", "ndtv", "bbcnews"]

    rae_ok, rae_ver = check_rae_cli()
    print(f"[*] Reverse API Engineer CLI detected: {rae_ver if rae_ok else 'Not installed (using reverse client)'}")
    print(f"[*] Ingesting handles: {', '.join(handles_list)}")

    try:
        result = run_node_ingestion(handles_list)
        print(f"[+] Successfully ingested {len(handles_list)} handle(s).")
        print(f"[+] Total Tracked Accounts: {result.get('totalAccounts')}, Total Posts: {result.get('totalPosts')}")
        print(f"[+] Store updated at: {args.output}")
    except Exception as e:
        print(f"[-] Error: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
