"""Read-only overview. Calendar dates use settings.TIME_ZONE."""
from collections import Counter, defaultdict
from datetime import timedelta


from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils.timezone import localdate

from . import finance, strategy
from .models import Event, Job
from .policy import H


def overview(query):
    days = int(query["days"]) if query.get("days") in ("7","30","90") else 30
    end = localdate()
    start = end - timedelta(days=days-1)
    prior = start - timedelta(days=days)
    dates = [prior + timedelta(days=i) for i in range(days*2)]
    counts, sources, sent, replies = Counter(), Counter(), Counter(), Counter()
    cash, costs = defaultdict(Counter), defaultdict(Counter)
    listings = (Job.objects.filter(first__date__range=(prior,end))
                .annotate(day=TruncDate("first")).values("day","src").annotate(n=Count("id")))
    for row in listings:
        counts[row["day"]] += row["n"]
        if row["day"] >= start:
            sources[row["src"]] += row["n"]
    events = Event.objects.filter(at__date__range=(prior,end)).annotate(day=TruncDate("at"))
    for row in events.filter(kind="Expired source").values("day").annotate(n=Count("id")):
        counts[row["day"]] += row["n"]
        if row["day"] >= start:
            sources[H] += row["n"]
    cohort = strategy.outcomes(prior,end)
    for row in cohort:
        sent[row["day"]] += 1
        replies[row["day"]] += int(row["replied"])
    # Add individual Decimal amounts. SQLite SUM on numeric fields may use floats.
    active=set()
    for day,unit,kind,amount in (events.filter(kind__in=(finance.INCOME,finance.COST))
            .exclude(currency="").values_list("day","currency","kind","amount").iterator()):
        series = cash if kind==finance.INCOME else costs
        series[unit][day] += amount
        if day >= start:
            active.add(unit)
    codes = sorted(set(cash)|set(costs),key=lambda c:(c not in active,c))
    code = query.get("currency")
    if code not in codes:
        code = codes[0] if codes else ""
    income,expense = cash[code],costs[code]

    def total(series, span):
        return sum(series[d] for d in span)

    def ratio(span):
        n = total(sent,span)
        return 100*total(replies,span)/n if n else None

    def metric(series, is_rate=False, is_money=False):
        def value(span):
            return ratio(span) if is_rate else total(series, span)
        current, previous = value(dates[days:]), value(dates[:days])
        delta = None
        if current is not None and previous is not None:
            if is_rate:
                delta = current - previous
            elif previous > 0:
                delta = 100*(current-previous)/previous
        if current is None or (is_money and not code):
            label = "—"
        elif is_rate:
            label = f"{current:.1f}%"
        elif is_money:
            label = f"{current:,.2f}".replace(",", " ")
        else:
            label = str(current)
        return dict(value=label, change=None if delta is None else f"{delta:+.1f}",
                    negative=delta is not None and delta<0,
                    trend=[None if is_rate and not sent[d] else float(value([d])) for d in dates[days:]])

    cards = [metric(counts),metric(sent),metric(replies,True),metric(income,is_money=True)]
    span=dates[days:]
    net=total(income,span)-total(expense,span)
    return dict(expenses=[float(expense[d]) for d in span],net=f"{net:.2f}",
                cohort=strategy.summary("",[row for row in cohort if row["day"]>=start]),
                days=days,start=start,end=end,currency=code,currencies=codes,
                cards=cards,sources=sources.most_common(),total=sum(sources.values()),
                dates=[d.strftime("%d.%m") for d in dates[days:]])
