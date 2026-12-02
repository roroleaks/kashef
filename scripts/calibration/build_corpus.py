"""Build the Engine A calibration corpus from a RAID sample and HC3.

Usage:
  python3 scripts/calibration/build_corpus.py <raid_sample.jsonl> <hc3_all.jsonl> <mage_sample.jsonl> <out_corpus.jsonl>

Sources (downloaded by fetch_raid.py / from the Hugging Face hub; not committed):
  * RAID (Dugan et al., ACL 2024) -- human text plus 6 chat models (ChatGPT, GPT-4, Llama-2-chat,
    Mistral-chat, Cohere-chat, MPT-chat); domains: abstracts, books, news. Plus a paraphrase-attack
    slice used only for robustness reporting.
  * HC3 (Guo et al., 2023) -- human vs ChatGPT answers; domains: reddit_eli5, finance, wiki_csai.
  * MAGE (Li et al., ACL 2024) -- human vs GPT-3.5-turbo / text-davinci-003 / LLaMA-65B; domains:
    yelp reviews, cmv opinion, wp stories, eli5, xsum news, sci_gen (fetched by fetch_mage.py).

Splitting is by topic group (RAID title / HC3 question) so the human and AI texts written about the
same prompt never straddle train and test.
"""
import hashlib
import json
import random
import re
import sys

MIN_WORDS = 150
random.seed(13)
TOKEN = re.compile(r"[^\W_]+(?:'[^\W_]+)?")


def n_words(t: str) -> int:
    return len(TOKEN.findall(t))


def detokenize(t: str) -> str:
    """Undo PTB-style tokenisation found in HC3 human answers (e.g. "you 're", "word ." )."""
    t = re.sub(r" (n't|'s|'re|'ve|'ll|'d|'m)\b", r"\1", t)
    t = re.sub(r"\s+([.,!?;:%)\]])", r"\1", t)
    t = re.sub(r"([(\[$])\s+", r"\1", t)
    t = re.sub(r'"\s+([^"]*?)\s+"', r'"\1"', t)
    t = re.sub(r"(\w) - (\w)", r"\1-\2", t)
    t = re.sub(r"\bURL_\d+\b", "the link", t)
    return re.sub(r"[ \t]+", " ", t).strip()


def split_of(group: str) -> str:
    h = int(hashlib.sha1(group.encode()).hexdigest(), 16) % 100
    return "test" if h < 30 else "train"


def main(raid_path: str, hc3_path: str, mage_path: str, out_path: str) -> None:
    rows = []
    for line in open(raid_path):
        r = json.loads(line)
        if n_words(r["text"]) < MIN_WORDS:
            continue
        group = f"raid:{r['domain']}:{r['title']}"
        rows.append({
            "id": f"raid-{r['id']}", "label": r["label"], "source": "raid", "domain": r["domain"],
            "model": r["model"], "group": group,
            "split": "robustness" if r.get("robustness_only") else split_of(group), "text": r["text"],
        })

    per_cell = {"reddit_eli5": 330, "finance": 330, "wiki_csai": 250}
    pools = {(d, lab): [] for d in per_cell for lab in ("human", "ai")}
    for qn, line in enumerate(open(hc3_path)):
        r = json.loads(line)
        if r["source"] not in per_cell:
            continue
        group = f"hc3:{r['source']}:{r['question'][:200]}"
        for key, lab in (("human_answers", "human"), ("chatgpt_answers", "ai")):
            for i, ans in enumerate(r[key]):
                text = detokenize(ans) if lab == "human" else ans.strip()
                if n_words(text) >= MIN_WORDS:
                    pools[(r["source"], lab)].append({
                        "id": f"hc3-{r['source']}-{lab}-{qn}-{i}", "label": lab, "source": "hc3",
                        "domain": r["source"], "model": "human" if lab == "human" else "chatgpt",
                        "group": group, "split": split_of(group), "text": text,
                    })
    for (dom, lab), pool in pools.items():
        random.shuffle(pool)
        rows.extend(pool[: per_cell[dom]])

    for line in open(mage_path):
        r = json.loads(line)
        if r["domain"] == "tldr":  # too few long human texts to balance
            continue
        group = f"mage:{r['id']}"
        rows.append({
            "id": r["id"], "label": r["label"], "source": "mage", "domain": f"mage_{r['domain']}",
            "model": r["model"], "group": group, "split": split_of(group), "text": r["text"],
        })

    with open(out_path, "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")

    from collections import Counter
    c = Counter((r["split"], r["label"]) for r in rows)
    print(f"{len(rows)} texts", dict(sorted(c.items())), file=sys.stderr)


if __name__ == "__main__":
    main(*sys.argv[1:5])
