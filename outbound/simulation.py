from __future__ import annotations

from typing import Any, Dict, List, Sequence

import numpy as np

TRIALS = 10_000
CHANNELS = 3
DEFAULT_BINS = 20


def _build_histogram(
    revenues: np.ndarray,
    total_wins: np.ndarray,
    deal_value: float,
) -> List[Dict[str, Any]]:
    rmin = float(np.min(revenues)) + 0.0
    rmax = float(np.max(revenues)) + 0.0
    min_wins = int(np.min(total_wins))
    max_wins = int(np.max(total_wins))

    if deal_value == 0.0 or min_wins == max_wins or rmax <= rmin:
        return [{"low": rmin, "high": rmin, "count": TRIALS}]

    bin_count = min(DEFAULT_BINS, max_wins - min_wins + 1)
    counts, edges = np.histogram(revenues, bins=bin_count, range=(rmin, rmax))

    if np.any(np.diff(edges) <= 0.0):
        return [{"low": rmin, "high": rmax, "count": TRIALS}]

    return [
        {
            "low": float(edges[i]) + 0.0,
            "high": float(edges[i + 1]) + 0.0,
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]


def simulate(
    volumes: Sequence[int],
    rates: Sequence[Sequence[float]],
    deal: float,
    target: float,
    volatility: float,
    seed: int = 42,
) -> Dict[str, Any]:
    vol_arr = np.asarray(volumes, dtype=np.int64)
    rates_arr = np.asarray(rates, dtype=np.float64)
    deal_value = float(deal)
    target_value = float(target)
    vol_frac = float(volatility) / 100.0

    rng = np.random.default_rng(seed)

    base_response = rates_arr[:, 0]
    downstream_prob = np.prod(rates_arr[:, 1:] / 100.0, axis=1)

    multipliers = rng.uniform(
        1.0 - vol_frac,
        1.0 + vol_frac,
        size=(TRIALS, CHANNELS),
    )
    adj_response = np.clip(base_response * multipliers, 0.0, 100.0)
    win_probs = np.clip((adj_response / 100.0) * downstream_prob, 0.0, 1.0)

    wins = rng.binomial(vol_arr, win_probs)
    total_wins = np.sum(wins, axis=1, dtype=np.int64)
    revenues = total_wins.astype(np.float64) * deal_value

    rmin = float(np.min(revenues)) + 0.0
    rmax = float(np.max(revenues)) + 0.0
    is_constant = (
        deal_value == 0.0
        or int(np.min(total_wins)) == int(np.max(total_wins))
        or rmax <= rmin
    )

    if is_constant:
        p10 = p50 = p90 = mean = rmin
    else:
        p10, p50, p90 = (
            float(val) + 0.0 for val in np.percentile(revenues, [10, 50, 90])
        )
        mean = float(np.mean(revenues)) + 0.0

    hits = int(np.count_nonzero(revenues >= target_value))
    hit = float((hits * 100.0) / TRIALS) + 0.0
    histogram = _build_histogram(revenues, total_wins, deal_value)

    return {
        "p10": p10,
        "p50": p50,
        "p90": p90,
        "mean": mean,
        "hit": hit,
        "histogram": histogram,
    }
