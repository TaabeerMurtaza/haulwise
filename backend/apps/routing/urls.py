from django.urls import path

from apps.routing.views import health, heatmap, places, places_reverse, plan

urlpatterns = [
    path("health", health, name="health"),
    path("plan", plan, name="plan"),
    path("heatmap", heatmap, name="heatmap"),
    path("places", places, name="places"),
    path("places/reverse", places_reverse, name="places-reverse"),
]
