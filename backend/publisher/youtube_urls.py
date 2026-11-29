
from django.urls import path

from .youtube_views import (
    YouTubeConnectView,
    YouTubeCallbackView,
    YouTubeStatusView,
    YouTubeDisconnectView,
    YouTubeUploadView,
)

urlpatterns = [
    path("connect/", YouTubeConnectView.as_view(), name="youtube-connect"),
    path("callback/", YouTubeCallbackView.as_view(), name="youtube-callback"),
    path("status/", YouTubeStatusView.as_view(), name="youtube-status"),
    path("disconnect/", YouTubeDisconnectView.as_view(), name="youtube-disconnect"),
    path("upload/", YouTubeUploadView.as_view(), name="youtube-upload"),
]
