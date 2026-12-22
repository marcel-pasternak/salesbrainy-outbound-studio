from __future__ import annotations

import json
import pytest

from outbound.simulation import simulate

BASE_VOLUMES = [1000, 2000, 500]
BASE_RATES = [
    [20.0, 50.0, 80.0, 50.0, 25.0],
    [10.0, 20.0, 50.0, 50.0, 20.0],
    [15.0, 40.0, 50.0, 50.0, 20.0],
]


def _assert_valid_result_shape(result: dict) -> None:
    assert set(result.keys()) == {"p10", "p50", "p90", "mean", "hit", "histogram"}
    for key in ("p10", "p50", "p90", "mean", "hit"):
        assert type(result[key]) is float

    assert 0.0 <= result["hit"] <= 100.0
    assert result["p10"] <= result["p50"] <= result["p90"]

    hist = result["histogram"]
    assert isinstance(hist, list) and len(hist) >= 1
    assert sum(bucket["count"] for bucket in hist) == 10_000

    for idx, bucket in enumerate(hist):
        assert set(bucket.keys()) == {"low", "high", "count"}
        assert type(bucket["low"]) is float
        assert type(bucket["high"]) is float
        assert type(bucket["count"]) is int
        assert bucket["count"] >= 0
        assert bucket["low"] <= bucket["high"]
        if idx > 0:
            assert hist[idx - 1]["high"] == bucket["low"]

    encoded = json.dumps(result, allow_nan=False)
    assert json.loads(encoded) == result


def test_normal_distribution_and_analytical_mean() -> None:
    result = simulate(
        volumes=BASE_VOLUMES,
        rates=BASE_RATES,
        deal=10_000.0,
        target=135_000.0,
        volatility=0.0,
        seed=42,
    )
    _assert_valid_result_shape(result)

    # Expected wins: 1000*0.01 + 2000*0.001 + 500*0.003 = 13.5 => $135,000
    assert result["mean"] == pytest.approx(135_000.0, abs=2_500.0)
    assert 35.0 <= result["hit"] <= 65.0
    assert len(result["histogram"]) > 1


def test_repeatability_and_seed_sensitivity() -> None:
    default_run = simulate(BASE_VOLUMES, BASE_RATES, 10_000.0, 120_000.0, 20.0)
    explicit_42 = simulate(
        BASE_VOLUMES, BASE_RATES, 10_000.0, 120_000.0, 20.0, seed=42
    )
    different_seed = simulate(
        BASE_VOLUMES, BASE_RATES, 10_000.0, 120_000.0, 20.0, seed=99
    )

    assert default_run == explicit_42
    assert default_run != different_seed


def test_volatility_widens_spread_and_clips_first_stage_at_100() -> None:
    vols = [10_000, 10_000, 10_000]
    rates = [[20.0, 50.0, 50.0, 50.0, 50.0]] * 3

    low_vol = simulate(vols, rates, 1_000.0, 750_000.0, volatility=0.0, seed=7)
    high_vol = simulate(vols, rates, 1_000.0, 750_000.0, volatility=50.0, seed=7)

    assert (high_vol["p90"] - high_vol["p10"]) > (low_vol["p90"] - low_vol["p10"])

    # Base response 90% with +/-50% volatility ranges [45%, 135%], clipped to 100%
    clipped = simulate(
        volumes=[1_000, 0, 0],
        rates=[[90.0, 100.0, 100.0, 100.0, 100.0], [0.0] * 5, [0.0] * 5],
        deal=100.0,
        target=90_000.0,
        volatility=50.0,
        seed=123,
    )
    _assert_valid_result_shape(clipped)
    assert clipped["histogram"][-1]["high"] <= 100_000.0
    assert clipped["p90"] == 100_000.0
    # Analytical E[min(90 * U(0.5, 1.5), 100)] * 1000 = 83,194.44
    assert clipped["mean"] == pytest.approx(83_194.44, abs=1_500.0)


def test_constant_zero_extremes() -> None:
    zero_volumes = simulate([0, 0, 0], BASE_RATES, 10_000.0, 1.0, 25.0)
    _assert_valid_result_shape(zero_volumes)
    assert zero_volumes == {
        "p10": 0.0,
        "p50": 0.0,
        "p90": 0.0,
        "mean": 0.0,
        "hit": 0.0,
        "histogram": [{"low": 0.0, "high": 0.0, "count": 10_000}],
    }

    zero_target = simulate([0, 0, 0], BASE_RATES, 10_000.0, 0.0, 25.0)
    assert zero_target["hit"] == 100.0

    zero_deal = simulate(BASE_VOLUMES, BASE_RATES, 0.0, 100.0, 10.0)
    _assert_valid_result_shape(zero_deal)
    assert zero_deal["histogram"] == [{"low": 0.0, "high": 0.0, "count": 10_000}]
    assert zero_deal["mean"] == 0.0
    assert zero_deal["hit"] == 0.0

    zero_rates = simulate(BASE_VOLUMES, [[0.0] * 5] * 3, 5_000.0, 500.0, 50.0)
    _assert_valid_result_shape(zero_rates)
    assert zero_rates["histogram"] == [{"low": 0.0, "high": 0.0, "count": 10_000}]
    assert zero_rates["hit"] == 0.0


def test_constant_deterministic_full_conversion() -> None:
    rates_100 = [[100.0, 100.0, 100.0, 100.0, 100.0]] * 3
    result = simulate(
        volumes=[10, 20, 30],
        rates=rates_100,
        deal=123.45,
        target=7_407.0,
        volatility=0.0,
        seed=42,
    )
    _assert_valid_result_shape(result)

    expected = 60 * 123.45
    assert result == {
        "p10": expected,
        "p50": expected,
        "p90": expected,
        "mean": expected,
        "hit": 100.0,
        "histogram": [{"low": expected, "high": expected, "count": 10_000}],
    }

    missed = simulate(
        volumes=[10, 20, 30],
        rates=rates_100,
        deal=123.45,
        target=expected + 0.01,
        volatility=0.0,
        seed=42,
    )
    assert missed["hit"] == 0.0


def test_small_discrete_support_and_fractional_deal_histogram() -> None:
    result = simulate(
        volumes=[2, 0, 0],
        rates=[[50.0, 100.0, 100.0, 100.0, 100.0], [0.0] * 5, [0.0] * 5],
        deal=0.1,
        target=0.1,
        volatility=0.0,
        seed=42,
    )
    _assert_valid_result_shape(result)
    assert len(result["histogram"]) == 3
    assert result["histogram"][0]["low"] == 0.0
    assert result["histogram"][-1]["high"] == pytest.approx(0.2)
    assert 70.0 <= result["hit"] <= 80.0
