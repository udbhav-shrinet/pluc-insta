#!/usr/bin/env python3
"""
Pluc-Insta Terminal Primitive Analyzer
Computes and outputs in-depth primitive statistics and leaderboards for Instagram creators.
"""

import sys
import json
import argparse
from pathlib import Path
from datetime import datetime

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "data" / "instagram.json"

def format_num(n):
    if n >= 1_000_000:
        return f"{n/1_000_000:.1f}M"
    if n >= 1_000:
        return f"{n/1_000:.1f}K"
    return str(n)

def run_analysis(handle="pluctv"):
    if not DATA_FILE.exists():
        print(f"[-] Data file {DATA_FILE} not found.", file=sys.stderr)
        sys.exit(1)

    with open(DATA_FILE) as f:
        store = json.load(f)

    accounts = store.get("accounts", {})
    if handle not in accounts:
        print(f"[-] Account @{handle} not found in store. Available: {', '.join(accounts.keys())}", file=sys.stderr)
        sys.exit(1)

    acc = accounts[handle]
    posts = acc.get("posts", [])
    profile = acc.get("profile", {})
    followers = profile.get("followers_count", 1)

    if not posts:
        print(f"[-] No posts available for @{handle}.")
        return

    # Basic calculations
    total_posts = len(posts)
    total_views = sum(p.get("views", 0) for p in posts)
    total_likes = sum(p.get("likes", 0) for p in posts)
    total_comments = sum(p.get("comments", 0) for p in posts)
    total_shares = sum(p.get("shares", 0) for p in posts)
    avg_er = sum(p.get("engagementRate", 0) for p in posts) / total_posts

    reels = [p for p in posts if p.get("mediaType") == "reel"]
    photos = [p for p in posts if p.get("mediaType") != "reel"]

    print("\n" + "="*70)
    print(f"  PLUC-INSTA PRIMITIVE ANALYSIS REPORT — @{handle.upper()}")
    print("="*70)
    print(f"  Creator:          {acc.get('name', handle)} ({profile.get('category', 'Media')})")
    print(f"  Followers:        {followers:,}")
    print(f"  Analyzed Posts:   {total_posts} spanning {posts[-1].get('dateStr')} to {posts[0].get('dateStr')}")
    print(f"  Total Views:      {total_views:,}  (Avg/Post: {format_num(total_views // total_posts)})")
    print(f"  Total Likes:      {total_likes:,}  |  Comments: {total_comments:,}  |  Shares: {total_shares:,}")
    print(f"  Mean Engagement:  {avg_er:.2f}%")
    print(f"  Format Mix:       Reels: {len(reels)} ({len(reels)/total_posts*100:.1f}%) | Photos: {len(photos)} ({len(photos)/total_posts*100:.1f}%)")
    print("-"*70)

    # Format Performance
    print("  FORMAT PRIMITIVES:")
    if reels:
        r_views = sum(p.get("views", 0) for p in reels) // len(reels)
        r_er = sum(p.get("engagementRate", 0) for p in reels) / len(reels)
        print(f"    • Reels:   Avg Views: {format_num(r_views)} | Avg ER: {r_er:.2f}% | Count: {len(reels)}")
    if photos:
        p_views = sum(p.get("views", 0) for p in photos) // len(photos)
        p_er = sum(p.get("engagementRate", 0) for p in photos) / len(photos)
        print(f"    • Photos:  Avg Views: {format_num(p_views)} | Avg ER: {p_er:.2f}% | Count: {len(photos)}")

    # Temporal
    hours = {}
    for p in posts:
        h = p.get("publishHour", 0)
        hours[h] = hours.get(h, 0) + 1
    best_h = sorted(hours.items(), key=lambda x: x[1], reverse=True)[0]
    print(f"  TEMPORAL PRIMITIVES:")
    print(f"    • Peak Publish Hour: {best_h[0]:02d}:00 UTC ({best_h[1]} posts published)")

    # Leaderboard: Top 5 by Views
    print("\n" + "-"*70)
    print("  LEADERBOARD: TOP 5 REELS / POSTS BY VIEWS")
    print("-"*70)
    top_views = sorted(posts, key=lambda x: x.get("views", 0), reverse=True)[:5]
    for idx, p in enumerate(top_views, 1):
        title = (p.get("title") or "").replace("\n", " ")[:45]
        print(f"  #{idx:<2} [{p.get('dateStr')}] Views: {format_num(p.get('views',0)):<7} ER: {p.get('engagementRate',0)}% | {title}.. (/{p.get('shortcode')})")

    # Leaderboard: Top 5 by Engagement Rate
    print("\n" + "-"*70)
    print("  LEADERBOARD: TOP 5 BY ENGAGEMENT RATE (ER)")
    print("-"*70)
    top_er = sorted(posts, key=lambda x: x.get("engagementRate", 0), reverse=True)[:5]
    for idx, p in enumerate(top_er, 1):
        title = (p.get("title") or "").replace("\n", " ")[:45]
        print(f"  #{idx:<2} [{p.get('dateStr')}] ER: {p.get('engagementRate',0):.2f}%   Likes: {p.get('likes',0):<5} | {title}.. (/{p.get('shortcode')})")

    # Benchmark Leaderboard
    print("\n" + "-"*70)
    print("  PUBLISHER BENCHMARK LEADERBOARD (ER & EFFICIENCY)")
    print("-"*70)
    benchmarks = []
    for h, data in accounts.items():
        h_posts = data.get("posts", [])
        if not h_posts:
            continue
        h_fol = data.get("profile", {}).get("followers_count", 1)
        h_likes = sum(x.get("likes", 0) for x in h_posts)
        h_comms = sum(x.get("comments", 0) for x in h_posts)
        h_er = (((h_likes + h_comms) / len(h_posts)) / h_fol) * 100 if h_fol else 0
        benchmarks.append({
            "handle": h,
            "name": data.get("name", h),
            "followers": h_fol,
            "posts": len(h_posts),
            "er": h_er
        })
    benchmarks.sort(key=lambda x: x["er"], reverse=True)
    for idx, b in enumerate(benchmarks, 1):
        marker = "★ [TARGET]" if b["handle"] == handle else " "
        print(f"  #{idx:<2} {b['name']:<18} ({b['handle']:<12}) {marker:<11} ER: {b['er']:.2f}% | Followers: {format_num(b['followers']):<6} | Posts: {b['posts']}")
    print("="*70 + "\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--handle", default="pluctv", help="Instagram handle to analyze")
    args = parser.parse_args()
    run_analysis(args.handle)
