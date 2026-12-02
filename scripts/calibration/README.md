# Engine A calibration

Reproduces `src/lib/detectors/model/engine-a-model.json` and `test/fixtures/model-parity.json`.

Requirements: Node 20+, Python 3.10+ with `numpy` and `scikit-learn` (`pip install numpy scikit-learn`), and network access to `huggingface.co` / `datasets-server.huggingface.co`.

```bash
mkdir -p .calibration && cd .calibration
python3 ../scripts/calibration/fetch_raid.py                 # -> raid_sample.jsonl (RAID, stratified sample)
python3 ../scripts/calibration/fetch_mage.py                 # -> mage_sample.jsonl (MAGE, stratified sample)
curl -L -o hc3_all.jsonl https://huggingface.co/datasets/Hello-SimpleAI/HC3/resolve/main/all.jsonl
cd ..
python3 scripts/calibration/build_corpus.py .calibration/raid_sample.jsonl .calibration/hc3_all.jsonl .calibration/mage_sample.jsonl .calibration/corpus.jsonl
npx tsx scripts/calibration/dump-features.ts .calibration/corpus.jsonl .calibration/features.jsonl
python3 scripts/calibration/fit.py .calibration/features.jsonl src/lib/detectors/model/engine-a-model.json .calibration/parity.json
python3 -c "import json; json.dump(json.load(open('.calibration/parity.json'))[:50], open('test/fixtures/model-parity.json','w'))"
npm test
```

`npm run calibrate` prints these steps.

Notes

* The sampling scripts use fixed random seeds, but the Hugging Face filter API may return rows in a different order over time, so a fresh run can produce a slightly different sample and metrics.
* The corpora are not committed (size and licensing: RAID and MAGE are distributed for research; HC3 is CC-BY-SA). Only the fitted model and a 50-row parity fixture are in the repository.
* `fit.py` documents the threshold policy (≤ 5% of human training texts flagged as AI; ≤ 10% of AI texts called human) and reports every metric on the held-out test split.
