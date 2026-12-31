from django.db import migrations,models
class Migration(migrations.Migration):
    dependencies=[("core","0001_initial")]
    operations=[migrations.CreateModel(name="ImportProgress",fields=[
        ("name",models.TextField(primary_key=True,serialize=False)),
        ("fresh",models.TextField(default="")),
        ("seen",models.JSONField(default=list))])]
