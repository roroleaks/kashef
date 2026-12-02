"""Fit the Engine A model and write src/lib/detectors/model/engine-a-model.json.

Usage:
  python3 scripts/calibration/fit.py <features.jsonl> <model_out.json> [<parity_out.json>]

Model: scikit-learn HistGradientBoostingClassifier on the continuous features from
src/lib/detectors/features.ts (computed by dump-features.ts, i.e. the production code).
The trees are exported to compact JSON and evaluated at runtime by src/lib/detectors/gbm.ts.
A logistic-regression baseline is also fitted and its metrics reported for comparison.

Decision thresholds are set on out-of-fold training predictions (GroupKFold by topic):
  * "Likely AI-assisted": p >= ai threshold, chosen so <= 5% of human training texts are flagged.
  * "Likely human":       p <= human threshold, chosen so <= 10% of AI training texts are called human.
  * otherwise "Mixed / uncertain".
All reported metrics are on the held-out test split, which is never used for fitting or thresholds.
"""
import json
import sys

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

MAX_HUMAN_FLAG_RATE = 0.05
MAX_AI_CALLED_HUMAN_RATE = 0.10
GBM_PARAMS = dict(max_iter=250, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=20,
                  l2_regularization=1.0, random_state=0)


def load(path):
    rows = [json.loads(l) for l in open(path)]
    return rows, list(rows[0]["features"].keys())


def matrix(rows, names):
    X = np.array([[r["features"][n] for n in names] for r in rows], dtype=float)
    y = np.array([1 if r["label"] == "ai" else 0 for r in rows])
    return X, y


def export_trees(model, names):
    trees = []
    for stage in model._predictors:
        nodes = stage[0].nodes
        trees.append({
            "f": [int(n["feature_idx"]) if not n["is_leaf"] else -1 for n in nodes],
            "t": [float(n["num_threshold"]) for n in nodes],
            "l": [int(n["left"]) for n in nodes],
            "r": [int(n["right"]) for n in nodes],
            "v": [round(float(n["value"]), 8) for n in nodes],
        })
    baseline = float(np.ravel(model._baseline_prediction)[0])
    return {"baseline": baseline, "featureOrder": names, "trees": trees}


def label_rates(p, y, human_thr, ai_thr):
    lab = np.where(p >= ai_thr, "ai", np.where(p <= human_thr, "human", "mixed"))
    r = lambda mask, v: round(float(np.mean(lab[mask] == v)), 3) if mask.any() else None
    return {
        "n": int(len(y)),
        "auc": round(float(roc_auc_score(y, p)), 3) if len(set(y)) > 1 else None,
        "ai_flagged_as_ai": r(y == 1, "ai"),
        "ai_called_human": r(y == 1, "human"),
        "human_called_human": r(y == 0, "human"),
        "human_flagged_as_ai": r(y == 0, "ai"),
        "mixed_rate": round(float(np.mean(lab == "mixed")), 3),
    }


def main(feat_path, model_out, parity_out=None):
    rows, names = load(feat_path)
    train = [r for r in rows if r["split"] == "train"]
    test = [r for r in rows if r["split"] == "test"]
    robust = [r for r in rows if r["split"] == "robustness"]
    Xtr, ytr = matrix(train, names)
    Xte, yte = matrix(test, names)
    groups = np.array([r["group"] for r in train])

    # Out-of-fold predictions for threshold selection
    oof = np.zeros(len(ytr))
    for tr_i, va_i in GroupKFold(n_splits=5).split(Xtr, ytr, groups):
        m = HistGradientBoostingClassifier(**GBM_PARAMS).fit(Xtr[tr_i], ytr[tr_i])
        oof[va_i] = m.predict_proba(Xtr[va_i])[:, 1]
    cv_auc = roc_auc_score(ytr, oof)
    ai_thr = float(np.quantile(oof[ytr == 0], 1 - MAX_HUMAN_FLAG_RATE))
    human_thr = min(float(np.quantile(oof[ytr == 1], MAX_AI_CALLED_HUMAN_RATE)), ai_thr - 0.05)

    model = HistGradientBoostingClassifier(**GBM_PARAMS).fit(Xtr, ytr)
    p_te = model.predict_proba(Xte)[:, 1]

    # Logistic baseline (reported only)
    mu, sd = Xtr.mean(0), Xtr.std(0)
    sd[sd == 0] = 1
    lr = LogisticRegression(C=0.3, max_iter=5000).fit((Xtr - mu) / sd, ytr)
    lr_auc = roc_auc_score(yte, lr.predict_proba((Xte - mu) / sd)[:, 1])

    def subset(pred):
        idx = [i for i, r in enumerate(test) if pred(r)]
        return label_rates(p_te[idx], yte[idx], human_thr, ai_thr)

    metrics = {
        "cvAuc": round(float(cv_auc), 3),
        "logisticBaselineTestAuc": round(float(lr_auc), 3),
        "test": label_rates(p_te, yte, human_thr, ai_thr),
        "testAtLeast250Words": subset(lambda r: r["words"] >= 250),
        "testByDomain": {d: subset(lambda r, d=d: r["domain"] == d) for d in sorted({r["domain"] for r in test})},
        "testByModel": {m: subset(lambda r, m=m: r["model"] == m) for m in sorted({r["model"] for r in test})},
    }
    if robust:
        Xr, yr = matrix(robust, names)
        metrics["paraphraseAttack"] = label_rates(model.predict_proba(Xr)[:, 1], yr, human_thr, ai_thr)

    # Leave-one-domain-out AUC (generalisation to unseen genres)
    allr = train + test
    Xa, ya = matrix(allr, names)
    lodo = {}
    for d in sorted({r["domain"] for r in allr}):
        tr_i = [i for i, r in enumerate(allr) if r["domain"] != d]
        te_i = [i for i, r in enumerate(allr) if r["domain"] == d]
        m2 = HistGradientBoostingClassifier(**GBM_PARAMS).fit(Xa[tr_i], ya[tr_i])
        lodo[d] = round(float(roc_auc_score(ya[te_i], m2.predict_proba(Xa[te_i])[:, 1])), 3)
    metrics["leaveOneDomainOutAuc"] = lodo

    reference = [{
        "name": n,
        "humanMedian": round(float(np.median(Xtr[ytr == 0, i])), 4),
        "aiMedian": round(float(np.median(Xtr[ytr == 1, i])), 4),
        "humanP25": round(float(np.quantile(Xtr[ytr == 0, i], 0.25)), 4),
        "humanP75": round(float(np.quantile(Xtr[ytr == 0, i], 0.75)), 4),
        "aiP25": round(float(np.quantile(Xtr[ytr == 1, i], 0.25)), 4),
        "aiP75": round(float(np.quantile(Xtr[ytr == 1, i], 0.75)), 4),
        "univariateAuc": round(float(roc_auc_score(ytr, Xtr[:, i])), 3),
    } for i, n in enumerate(names)]

    out = {
        "version": "2.0.0",
        "type": "gradient-boosted-trees",
        "trainedOn": {
            "corpora": [
                "RAID (Dugan et al., ACL 2024): abstracts, books, news; human + ChatGPT, GPT-4, Llama-2-chat, Mistral-chat, Cohere-chat, MPT-chat",
                "HC3 (Guo et al., 2023): reddit_eli5, finance, wiki_csai; human + ChatGPT",
                "MAGE (Li et al., ACL 2024): yelp, cmv, wp, eli5, xsum, sci_gen; human + GPT-3.5-turbo, text-davinci-003, LLaMA-65B",
            ],
            "trainTexts": len(train), "testTexts": len(test), "minWords": 150, "language": "English",
        },
        "thresholds": {"human": round(human_thr, 4), "ai": round(ai_thr, 4)},
        "reference": reference,
        "metrics": metrics,
        "gbm": export_trees(model, names),
    }
    json.dump(out, open(model_out, "w"), separators=(",", ":"))
    if parity_out:
        k = min(200, len(test))
        json.dump([{"features": test[i]["features"], "p": float(p_te[i])} for i in range(k)], open(parity_out, "w"))

    show = {k: v for k, v in metrics.items() if k not in ("testByDomain", "testByModel")}
    print(json.dumps(show, indent=1))
    for k in ("testByDomain", "testByModel"):
        for name, v in metrics[k].items():
            print(k, name, v)
    print("thresholds", out["thresholds"])


if __name__ == "__main__":
    main(*sys.argv[1:])
