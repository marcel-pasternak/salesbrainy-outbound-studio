"""Forward-looking, fixed-capacity recovery scenarios. No actuals leave the browser."""
from math import prod
from typing import Literal
from pydantic import Field
from outbound.analysis import Plan, schedule, Volume


class Recovery(Plan):
    mode: Literal["recovery"]
    elapsed: int = Field(ge=0, le=12)
    callLimit: Volume
    emailLimit: Volume
    socialLimit: Volume


def recovery(p: Recovery):
    days = [d for d, _ in schedule(p)]
    eligible = max(0, 12 - p.lag)
    future = sum(days[p.elapsed:eligible])
    downstream = prod(x / 100 for x in (p.show, p.qualify, p.win)) * p.deal
    rows = []
    for name, base, limit, reply, booking in [
        ("Phone", p.calls, p.callLimit, p.connect, p.book),
        ("Email", p.emails, p.emailLimit, p.reply, p.emailBook),
        ("LinkedIn", p.social, p.socialLimit, p.accept, p.socialBook),
    ]:
        if limit < base:
            raise ValueError("Daily limits must cover the current plan")
        unit = downstream * (reply / 100) * (booking / 100)
        rows.append(dict(channel=name, base=base, limit=limit, lift=unit * future))
    return dict(eligibleMonths=max(0, eligible - p.elapsed), productiveDays=future,
                futureRevenue=sum(r["base"] * r["lift"] for r in rows), channels=rows,
                maximumLift=sum((r["limit"]-r["base"])*r["lift"] for r in rows))
