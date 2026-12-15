from django.db import models


class Project(models.Model):
    title = models.CharField(max_length=180)
    slug = models.SlugField(unique=True)
    category = models.CharField(max_length=100)
    location = models.CharField(max_length=160, blank=True)
    location_approved = models.BooleanField(default=False)
    concept = models.TextField()
    related_services = models.JSONField(default=list, blank=True)
    related_products = models.ManyToManyField("catalog.Product", blank=True)
    is_published = models.BooleanField(default=False)


class ProjectImage(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="gallery",
    )
    image = models.ImageField(upload_to="portfolio/")
    alt_text = models.CharField(max_length=180)
    position = models.PositiveIntegerField(default=0)
