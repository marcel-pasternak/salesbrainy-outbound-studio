"""Outbound Studio v1. All rates are percentages, amounts are USD."""
from math import ceil, prod
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field
from outbound.simulation import simulate

Rate = Annotated[float, Field(ge=0, le=100)]
Volume = Annotated[int, Field(ge=0, le=2000)]


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    reps: int = Field(ge=0, le=10000)
    hires: int = Field(ge=0, le=1000)
    ramp: int = Field(ge=0, le=24)
    lag: int = Field(ge=0, le=36)
    days: int = Field(ge=0, le=31)
    calls: Volume
    connect: Rate
    book: Rate
    show: Rate
    qualify: Rate
    win: Rate
    deal: float = Field(ge=0, le=100000000)
    cost: float = Field(ge=0, le=1000000)
    target: float = Field(ge=0, le=1e12)
    emails: Volume = 0
    reply: Rate = 3
    emailBook: Rate = 20
    social: Volume = 0
    accept: Rate = 6
    socialBook: Rate = 15
    margin: Rate = 80
    overhead: float = Field(default=0, ge=0, le=1e8)
    volatility: float = Field(default=20, ge=0, le=50)


def schedule(p):
    for month in range(1, 13):
        productive = p.reps + p.hires * sum(
            min(1, age / max(1, p.ramp)) for age in range(1, month + 1)
        )
        yield productive * p.days, (p.reps + month * p.hires) * p.cost + p.overhead


def analyze(p: Plan):
    months = list(schedule(p))
    days = sum(x for x, _ in months[:max(0, 12 - p.lag)])
    spend = sum(s for _, s in months)
    channels = [("Phone", p.calls, p.connect, p.book),
                ("Email", p.emails, p.reply, p.emailBook),
                ("LinkedIn", p.social, p.accept, p.socialBook)]
    volumes = [round(days * count) for _, count, _, _ in channels]
    rates = [[first, book, p.show, p.qualify, p.win] for _, _, first, book in channels]
    risk = simulate(volumes, rates, p.deal, p.target, p.volatility)
    rows, sensitivity = [], []
    for (name, _, _, _), n, stages in zip(channels, volumes, rates):
        wins = n * prod(x / 100 for x in stages)
        rows.append(dict(channel=name, touches=n, wins=wins, revenue=wins * p.deal))
        for j, label in enumerate(["response" if name != "Phone" else "connect",
                                   "booking", "attendance", "qualification", "win"]):
            if stages[j] > 99 or n == 0:
                continue
            lift = n * p.deal * .01 * prod(x / 100 for k, x in enumerate(stages) if k != j)
            if lift > 0:
                sensitivity.append(dict(channel=name, stage=label, lift=lift))
    sensitivity.sort(key=lambda x: -x["lift"])
    wins = sum(r["wins"] for r in rows)
    gross = wins * p.deal * p.margin / 100
    per_win = p.deal * p.margin / 100
    return dict(version=1, runs=10000, risk=risk, channels=rows, allocation=allocation(p, rates, days),
                sensitivity=sensitivity, spend=spend, contribution=gross-spend,
                roi=100*(gross-spend)/spend if spend else None,
                cac=spend/wins if wins else None,
                payback=12*spend/gross if gross else None,
                breakEven=0 if not spend else ceil(spend/per_win) if per_win else None)


def allocation(p, rates, days):
    """Exact linear optimum at fixed touch count, bounded by channel movement."""
    base = [p.calls, p.emails, p.social]
    yields = [p.deal * prod(r/100 for r in stage) for stage in rates]
    order = sorted(range(3), key=lambda i: -yields[i])
    limits = [n//5 for n in base]
    plan = base.copy()
    for best in order:
        for worst in reversed(order):
            if yields[best] <= yields[worst]:
                continue
            shift = min(base[best]+limits[best]-plan[best], 2000-plan[best],
                        plan[worst]-base[worst]+limits[worst])
            plan[best] += shift
            plan[worst] -= shift
    lift = sum((x-y)*r*days for x,y,r in zip(plan,base,yields))
    return dict(daily=plan if lift>0 else base, lift=max(0,lift))
