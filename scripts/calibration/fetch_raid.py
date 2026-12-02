"""Fetch a stratified sample of the RAID benchmark (Dugan et al., ACL 2024) via the HF datasets-server filter API."""
import json, random, time, urllib.parse, urllib.request, os, sys

OUT = os.path.join(os.path.dirname(__file__), "raid_sample.jsonl")
DOMAINS = ["abstracts", "books", "news", "reddit", "reviews", "wiki"]
AI_MODELS = ["chatgpt", "gpt4", "llama-chat", "mistral-chat", "cohere-chat", "mpt-chat"]
random.seed(7)


def fetch(where, length=100, offset=0):
    q = urllib.parse.urlencode({"dataset": "liamdugan/raid", "config": "raid", "split": "train",
                                "where": where, "length": length, "offset": offset})
    for attempt in range(6):
        try:
            with urllib.request.urlopen("https://datasets-server.huggingface.co/filter?" + q, timeout=90) as r:
                return json.load(r)
        except Exception as e:  # 429 / transient
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"failed: {where}")


def grab(where, n_pages, label, extra=None):
    first = fetch(where, length=1)
    total = first["num_rows_total"]
    rows = []
    offsets = random.sample(range(0, max(1, total - 100), 100), min(n_pages, max(1, total // 100)))
    for off in offsets:
        d = fetch(where, 100, off)
        for r in d["rows"]:
            x = r["row"]
            rows.append({"id": x["id"], "label": label, "model": x["model"], "domain": x["domain"],
                         "attack": x["attack"], "decoding": x["decoding"], "title": x["title"],
                         "source_id": x["source_id"] or x["id"], "text": x["generation"], **(extra or {})})
        time.sleep(1)
    return rows


all_rows = []
for dom in DOMAINS:
    h = grab(f"\"model\"='human' AND \"domain\"='{dom}' AND \"attack\"='none'", 3, "human")
    all_rows += h
    print(dom, "human", len(h), file=sys.stderr)
    for m in AI_MODELS:
        a = grab(f"\"model\"='{m}' AND \"domain\"='{dom}' AND \"attack\"='none' AND \"repetition_penalty\"='no'", 1, "ai")
        all_rows += a[:55]
        print(dom, m, len(a[:55]), file=sys.stderr)
# robustness-only set: paraphrased AI text (never used for training)
for dom in ["news", "wiki", "abstracts"]:
    p = grab(f"\"model\"='chatgpt' AND \"domain\"='{dom}' AND \"attack\"='paraphrase'", 1, "ai", {"robustness_only": True})
    all_rows += p[:40]

with open(OUT, "w") as f:
    for r in all_rows:
        f.write(json.dumps(r) + "\n")
print("total", len(all_rows), file=sys.stderr)
