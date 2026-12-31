from unittest.mock import patch
from django.test import TestCase, RequestFactory
from . import queue, views
from .models import Task


class QueueTransitions(TestCase):
    def setUp(self):
        self.task = queue.enqueue("probe")

    def action(self, action):
        views.change(RequestFactory().post("/ai", {"action": action, "task": self.task.pk}))

    def test_cancel_during_claim(self):
        from django.db.models.query import QuerySet
        first = QuerySet.first

        def interrupted(qs):
            selected = first(qs)
            if qs.model is Task and selected:
                self.action("cancel")
            return selected

        with patch.object(QuerySet, "first", interrupted), patch.object(queue, "execute") as execute:
            queue.step()
            execute.assert_not_called()

    def test_old_cancel_button(self):
        Task.objects.update(state=queue.DONE)
        self.action("cancel")
        self.assertEqual(Task.objects.get().state, queue.DONE)

    def test_running_retry(self):
        Task.objects.update(state=queue.RUN)
        self.action("retry")
        self.assertEqual(Task.objects.count(), 1)

    def test_cancelled_probe(self):
        Task.objects.update(state=queue.RUN)
        def cancel():
            self.action("cancel")
            return []
        before = queue.profile().diagnostics
        with patch.object(queue, "local", cancel), patch.object(queue, "Ollama"):
            queue.execute(self.task)
        self.assertEqual(queue.profile().diagnostics, before)

    def test_retry_after_cancel(self):
        self.action("cancel")
        self.action("retry")
        self.assertEqual(Task.objects.filter(state=queue.WAIT).count(), 1)
