"""Fetch a MAGE slice (Li et al., ACL 2024) via the HF datasets-server filter API. MAGE label: 1 = human, 0 = machine."""
import json, random, re, sys, time
from probe import q
random.seed(11)
DOMAINS = ["yelp", "cmv", "wp", "eli5", "xsum", "tldr", "sci_gen"]
AI_WHERE = "(\"src\" LIKE '%gpt-3.5-trubo' OR \"src\" LIKE '%text-davinci-003' OR \"src\" LIKE '%65B')"
TOK = re.compile(r"[^\W_]+(?:'[^\W_]+)?")
out = open("mage_sample.jsonl", "w")
for d in DOMAINS:
    for lab, where in (("human", f"\"src\"='{d}_human'"), ("ai", f"\"src\" LIKE '{d}_machine%' AND {AI_WHERE}")):
        total = q("yaful/MAGE", where, 1).get("num_rows_total", 0)
        kept = 0
        offs = random.sample(range(0, max(1, total - 100), 100), min(6, max(1, total // 100)))
        for off in offs:
            for r in q("yaful/MAGE", where, 100, off).get("rows", []):
                x = r["row"]
                if len(TOK.findall(x["text"])) >= 150 and kept < 260:
                    out.write(json.dumps({"id": f"mage-{d}-{lab}-{r['row_idx']}", "label": lab, "domain": d, "model": x["src"].split("_")[-1] if lab == "ai" else "human", "src": x["src"], "text": x["text"]}) + "\n")
                    kept += 1
            time.sleep(1)
        print(d, lab, "total", total, "kept", kept, file=sys.stderr)
