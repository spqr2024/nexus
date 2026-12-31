from django.db import models as m
from django.utils.timezone import now


class Profile(m.Model):
    data = m.JSONField(default=dict)
    gen = m.CharField(default="qwen3:4b", max_length=120)
    emb = m.CharField(default="qwen3-embedding:0.6b", max_length=120)
    paused = m.BooleanField(default=False)
    auto = m.BooleanField(default=False)
    query = m.TextField(default="")
    search = m.JSONField(default=dict)
    diagnostics = m.TextField(default="")


class Source(m.Model):
    name = m.CharField(primary_key=True, max_length=30)
    schedule = m.BooleanField(default=False)
    pending = m.BooleanField(default=False)
    cursor = m.TextField(default="")
    due = m.DateTimeField(default=now)
    success = m.DateTimeField(null=True)
    message = m.TextField(default="Нет загрузок")
    blocked = m.BooleanField(default=False)


class Deal(m.Model):
    stage = m.TextField(default="")
    client = m.TextField(default="")
    group = m.TextField(default="")
    estimate = m.JSONField(default=dict)
    created = m.DateTimeField(default=now)


class Job(m.Model):
    deal = m.OneToOneField(Deal, on_delete=m.CASCADE, related_name="job")
    src = m.TextField()
    key = m.TextField()
    data = m.JSONField()
    first = m.DateTimeField(default=now)
    checked = m.DateTimeField(default=now)
    expires = m.DateTimeField(null=True)
    status = m.TextField(default="active")
    ai = m.JSONField(default=dict)
    vector = m.JSONField(default=dict)

    class Meta:
        unique_together = ("src", "key")


class Event(m.Model):
    deal = m.ForeignKey(Deal, on_delete=m.CASCADE)
    kind = m.TextField()
    text = m.TextField(default="")
    currency = m.TextField(default="")
    amount = m.DecimalField(max_digits=14, decimal_places=2, default=0)
    at = m.DateTimeField(default=now)


class Task(m.Model):
    job = m.ForeignKey(Job, null=True, on_delete=m.CASCADE)
    action = m.TextField()
    state = m.TextField(default="Очередь")
    priority = m.IntegerField(default=0)
    at = m.DateTimeField(default=now)


class ImportProgress(m.Model):
    name = m.TextField(primary_key=True)
    fresh = m.TextField(default="")
    seen = m.JSONField(default=list)
