#!/usr/bin/env python3
"""
Reusable fal.ai Image-to-3D (.glb) generator for Cozy Clean House 3D hero tools.
Uses fal-ai/trellis-2 (clean remeshed PBR GLB with web-friendly polycount).
"""
import argparse
import base64
import json
import mimetypes
import os
import sys
import time
import urllib.error
import urllib.request


def fal_req(url: str, key: str, data=None, method=None):
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(
        url,
        data=body,
        method=method or ("POST" if body is not None else "GET"),
        headers={
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        print(f"HTTP {e.code} on {url}: {err_body[:500]}", file=sys.stderr)
        sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image_path", help="Input product reference image path")
    ap.add_argument("output_glb", help="Output .glb path")
    ap.add_argument("--model", default="fal-ai/trellis-2")
    ap.add_argument("--resolution", type=int, default=1024)
    ap.add_argument("--decimation", type=int, default=28000)
    ap.add_argument("--texture-size", type=int, default=1024)
    args = ap.parse_args()

    key = os.environ.get("FAL_KEY", "").strip()
    if not key:
        print("ERROR: FAL_KEY env var is empty", file=sys.stderr)
        sys.exit(1)

    mime, _ = mimetypes.guess_type(args.image_path)
    mime = mime or "image/jpeg"
    with open(args.image_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")

    if "trellis" in args.model:
        payload = {
            "image_url": f"data:{mime};base64,{b64}",
            "resolution": args.resolution,
            "decimation_target": args.decimation,
            "texture_size": args.texture_size,
            "remesh": True,
        }
    else:
        payload = {
            "input_image_url": f"data:{mime};base64,{b64}",
            "enable_pbr": True,
            "face_count": args.decimation,
            "generate_type": "Normal",
        }

    endpoint = f"https://queue.fal.run/{args.model}"
    print(f"Submitting {os.path.basename(args.image_path)} -> {endpoint} ...")
    sub = fal_req(endpoint, key, payload)
    req_id = sub.get("request_id")
    status_url = sub.get("status_url")
    response_url = sub.get("response_url")
    print(f"Queued request_id={req_id}")

    for i in range(120):
        st = fal_req(status_url, key)
        status = st.get("status")
        if i % 3 == 0 or status != "IN_PROGRESS":
            print(f"[{i * 3:3d}s] status={status}", flush=True)
        if status == "COMPLETED":
            break
        if status in ("FAILED", "CANCELLED"):
            print("Job failed:", st, file=sys.stderr)
            sys.exit(1)
        time.sleep(3)

    res = fal_req(response_url, key)
    glb_url = (res.get("model_glb") or {}).get("url")
    if not glb_url:
        glb_url = ((res.get("model_urls") or {}).get("glb") or {}).get("url")
    if not glb_url:
        print("No GLB URL found in response:", json.dumps(res)[:600], file=sys.stderr)
        sys.exit(1)

    os.makedirs(os.path.dirname(os.path.abspath(args.output_glb)), exist_ok=True)
    print(f"Downloading GLB -> {args.output_glb} ...")
    req = urllib.request.Request(glb_url, headers={"User-Agent": "CozyCleanHouse/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(args.output_glb, "wb") as out:
        out.write(resp.read())
    size = os.path.getsize(args.output_glb)
    print(f"SUCCESS: {args.output_glb} ({size:,} bytes, {size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
