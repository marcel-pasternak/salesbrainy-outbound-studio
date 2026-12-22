import pytest
from fastapi.testclient import TestClient
from api.outbound import app

client = TestClient(app)
url = "/api/outbound/"
sample = dict(reps=5, hires=1, ramp=3, lag=2, days=20, calls=50, connect=8,
              book=15, show=80, qualify=50, win=25, deal=10000, cost=6200, target=1400000)


def post(**kw):
    r = client.post(url, json={**sample, **kw})
    assert r.status_code == 200, r.text
    assert r.headers["cache-control"] == "no-store"
    return r.json()


def test_growth_plan():
    data = post()
    assert abs(data["channels"][0]["revenue"] - 1144000) <= 6
    assert data["spend"] == 855600
    assert data["breakEven"] == 107
    assert abs(data["risk"]["mean"]-1144000)<10000
    assert sum(x["count"] for x in data["risk"]["histogram"])==10000
    assert data == post()


def test_all_channels():
    data=post(emails=12,social=5)
    assert all(c["wins"]>0 for c in data["channels"])
    assert data["risk"]["mean"]>post()["risk"]["mean"]
    assert data["sensitivity"]==sorted(data["sensitivity"],key=lambda x:-x["lift"])


def test_lag_and_zero():
    data=post(lag=12)
    assert data["risk"]["hit"]==0 and data["cac"] is None
    assert data["roi"]==-100 and data["payback"] is None
    assert post(target=0)["risk"]["hit"]==100
    assert post(margin=0)["breakEven"] is None
    assert post(cost=0)["roi"] is None


def test_revenue_and_return():
    data=post(reps=1,hires=0,days=1,calls=1,lag=0,connect=100,book=100,
              show=100,qualify=100,win=100,deal=1000,target=12000,
              volatility=0,margin=80,cost=350,overhead=50)
    assert data["risk"]["hit"]==100
    assert data["contribution"]==4800 and data["roi"]==100
    assert data["payback"]==6 and data["cac"]==400


@pytest.mark.parametrize("changes", [dict(reps=-1),dict(emails=2.5),dict(win=101),
    dict(margin="80"),dict(name="private"),dict(volatility=51),dict(days=True)])
def test_bad_input(changes):
    assert client.post(url,json={**sample,**changes}).status_code==422


def test_request_contract():
    assert client.post(url,content="x"*4100).status_code==413
    assert client.post(url,content="text").status_code==415
    assert url in client.get(url).json()["paths"]


def test_mix():
    assert post()["allocation"]["lift"]==0
    proposed=post(emails=50,social=20)["allocation"]
    assert sum(proposed["daily"])==120
    assert proposed["lift"]>0
    assert all(abs(n-base)<=base//5 for n,base in zip(proposed["daily"],[50,50,20]))


def test_recovery_capacity():
    opts = dict(mode="recovery", elapsed=3, callLimit=70, emailLimit=20, socialLimit=10)
    r = post(**opts, reps=1, hires=0, lag=2)
    assert r["eligibleMonths"] == 7
    assert r["productiveDays"] == 140
    assert r["futureRevenue"] == pytest.approx(84000)
    assert r["channels"][0]["lift"] == pytest.approx(1680)
    assert r["maximumLift"] == pytest.approx(20*1680 + 20*840 + 10*1260)
    assert post(**opts, lag=9)["maximumLift"] == 0
    assert post(**opts, win=0)["maximumLift"] == 0
    assert post(**{**opts, "elapsed": 0})["futureRevenue"] == pytest.approx(1144000)
    for bad in (dict(callLimit=49), dict(elapsed=13), dict(elapsed=True), dict(actuals=[1])):
        assert client.post(url, json={**sample, **opts, **bad}).status_code == 422
