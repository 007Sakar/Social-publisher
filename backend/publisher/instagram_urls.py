from django.urls import path

from .instagram_views import (
    InstagramConnectView,
    InstagramCallbackView,
    InstagramStatusView,
    InstagramImagePublishView,
    InstagramReelPublishView,
    InstagramCarouselPublishView,
)

urlpatterns = [
    path(
        "connect/",
        InstagramConnectView.as_view(),
        name="instagram-connect",
    ),
    path(
        "callback/",
        InstagramCallbackView.as_view(),
        name="instagram-callback",
    ),
    path(
        "status/",
        InstagramStatusView.as_view(),
        name="instagram-status",
    ),
    path(
        "publish-image/",
        InstagramImagePublishView.as_view(),
        name="instagram-publish-image",
    ),
    path(
    "publish-reel/",
    InstagramReelPublishView.as_view(),
    name="instagram-publish-reel",
    ),

    path(
    "publish-carousel/",
    InstagramCarouselPublishView.as_view(),
    name="instagram-publish-carousel",
    ),
]