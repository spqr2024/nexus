from django.core.management.base import BaseCommand

from core.models import Source
from core.policy import H, J


class Command(BaseCommand):
    help = "Поставить загрузку публичных источников в очередь worker"

    def add_arguments(self, parser):
        parser.add_argument("--source", choices=[J, H])

    def handle(self, *args, **options):
        for name in [options["source"]] if options["source"] else [J, H]:
            source = Source.objects.get_or_create(name=name)[0]
            Source.objects.filter(pk=name).update(pending=True)
            self.stdout.write(f"{name} · в очереди · не раньше {source.due}")
