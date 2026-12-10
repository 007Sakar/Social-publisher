import logging
import secrets
import os
import mimetypes

from django.core.cache import cache
from django.utils import timezone
from django.shortcuts import redirect, get_object_or_404

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework import status

from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

from .youtube_utils import (
    create_youtube_flow,
    encrypt_token,
    get_youtube_credentials,
)

from .models import YouTubeAccount, Media, ScheduledPost
logger = logging.getLogger(__name__)

FRONTEND_URL = "http://localhost:5173/"


class YouTubeConnectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        state = secrets.token_urlsafe(32)

        try:
            flow = create_youtube_flow(state=state)

            authorization_url, _ = flow.authorization_url(
                access_type="offline",
                include_granted_scopes="true",
                prompt="consent",
            )

            # Store the user ID and PKCE verifier temporarily.
            cache.set(
                f"youtube_oauth_state:{state}",
                {
                    "user_id": request.user.id,
                    "code_verifier": flow.code_verifier,
                },
                timeout=600
            )

            return Response({
                "authorization_url": authorization_url
            })

        except Exception:
            logger.exception("Could not start YouTube OAuth connection")

            return Response(
                {"error": "Could not start YouTube connection."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class YouTubeCallbackView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        error = request.query_params.get("error")

        if error:
            return redirect(f"{FRONTEND_URL}?youtube=error")

        state = request.query_params.get("state")

        if not state:
            return redirect(f"{FRONTEND_URL}?youtube=error")

        cache_key = f"youtube_oauth_state:{state}"
        oauth_data = cache.get(cache_key)

        if not oauth_data:
            logger.warning("YouTube OAuth state missing or expired.")
            return redirect(f"{FRONTEND_URL}?youtube=error")

        # Consume the state so it cannot be reused.
        cache.delete(cache_key)

        user_id = oauth_data.get("user_id")
        code_verifier = oauth_data.get("code_verifier")

        if not user_id or not code_verifier:
            logger.error("YouTube OAuth session data is incomplete.")
            return redirect(f"{FRONTEND_URL}?youtube=error")

        try:
            # Recreate the OAuth flow using the original PKCE verifier.
            flow = create_youtube_flow(
                state=state,
                code_verifier=code_verifier,
            )

            flow.fetch_token(
                authorization_response=request.build_absolute_uri()
            )

            credentials = flow.credentials

            youtube = build(
                "youtube",
                "v3",
                credentials=credentials,
            )

            channel_response = youtube.channels().list(
                part="snippet",
                mine=True,
            ).execute()

            channels = channel_response.get("items", [])

            if not channels:
                logger.warning(
                    "No YouTube channel found for the authorized Google account."
                )
                return redirect(f"{FRONTEND_URL}?youtube=error")

            channel = channels[0]
            channel_id = channel["id"]
            channel_title = channel["snippet"]["title"]

            account, created = YouTubeAccount.objects.get_or_create(
                owner_id=user_id,
                channel_id=channel_id,
                defaults={
                    "channel_title": channel_title,
                    "encrypted_access_token": encrypt_token(
                        credentials.token
                    ),
                    "encrypted_refresh_token": encrypt_token(
                        credentials.refresh_token
                    ),
                    "token_expiry": credentials.expiry,
                },
            )

            if not created:
                account.channel_title = channel_title

                account.encrypted_access_token = encrypt_token(
                    credentials.token
                )

                # Preserve the existing refresh token if Google
                # does not return a new one.
                if credentials.refresh_token:
                    account.encrypted_refresh_token = encrypt_token(
                        credentials.refresh_token
                    )

                account.token_expiry = credentials.expiry

                account.save()

            logger.info(
                "YouTube channel connected successfully for user ID %s.",
                user_id,
            )

            return redirect(f"{FRONTEND_URL}?youtube=connected")

        except Exception:
            logger.exception("YouTube OAuth callback failed")
            return redirect(f"{FRONTEND_URL}?youtube=error")


class YouTubeStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        accounts = YouTubeAccount.objects.filter(
            owner=request.user
        ).order_by("-connected_at")

        return Response([
            {
                "id": account.id,
                "channel_id": account.channel_id,
                "channel_title": account.channel_title,
                "connected_at": account.connected_at,
            }
            for account in accounts
        ])


class YouTubeDisconnectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        account_id = request.data.get("account_id")

        if not account_id:
            return Response(
                {"error": "account_id is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        account = get_object_or_404(
            YouTubeAccount,
            id=account_id,
            owner=request.user
        )

        account.delete()

        return Response({
            "message": "YouTube account disconnected successfully."
        })


class YouTubeUploadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        account_id = request.data.get("account_id")
        media_id = request.data.get("media_id")
        title = request.data.get("title", "")
        if not isinstance(title, str):
            title = ""
        title = title.strip()
        description = request.data.get("description", "")
        if not isinstance(description, str):
            description = ""

        privacy_status = request.data.get("privacy_status", "private")
        if not isinstance(privacy_status, str):
         privacy_status = "private"
        privacy_status = privacy_status.lower()

        # Validate required fields.
        if not account_id or not media_id or not title:
            return Response(
                {"error": "Account, video, and title are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(title) > 100:
            return Response(
                {"error": "Video title cannot exceed 100 characters."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(description) > 5000:
            return Response(
                {"error": "Description cannot exceed 5000 characters."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if privacy_status not in ["private", "unlisted", "public"]:
            return Response(
                {"error": "Invalid video visibility setting."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Only allow the logged-in user to access their own accounts.
        account = get_object_or_404(
            YouTubeAccount,
            id=account_id,
            owner=request.user
        )

        # Only allow videos from the logged-in user's Media Library.
        media = get_object_or_404(
            Media,
            id=media_id,
            owner=request.user,
            media_type="video"
        )

        if not media.file:
            return Response(
                {"error": "The selected media has no video file."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            credentials = get_youtube_credentials(account)

            youtube = build(
                "youtube",
                "v3",
                credentials=credentials,
                cache_discovery=False
            )

            mime_type, _ = mimetypes.guess_type(media.file.path)

            upload_file = MediaFileUpload( 
                media.file.path,
                mimetype=mime_type or "application/octet-stream",
                chunksize=8 * 1024 * 1024,
                resumable=True
) 

            upload_request = youtube.videos().insert(
                part="snippet,status",
                body={
                    "snippet": {
                        "title": title,
                        "description": description,
                    },
                    "status": {
                        "privacyStatus": privacy_status,
                    },
                },
                media_body=upload_file
            )

            result = upload_request.execute()

            video_id = result.get("id")
            video_url = f"https://www.youtube.com/watch?v={video_id}"

            ScheduledPost.objects.create(
                owner=request.user,
                caption=title,
                media=media,
                platforms=["youtube"],
                status="published",
                platform_results={
                    "youtube": {
                        "video_id": video_id,
                        "video_url": video_url,
                        "title": title,
                        "description": description,
                        "channel_id": account.channel_id,
                        "channel_title": account.channel_title,
                        "privacy_status": privacy_status,
                        "published_at": timezone.now().isoformat(),
        }
    }
)

            logger.info(
                "YouTube video uploaded successfully for user ID %s",
                request.user.id
            )

            return Response({
                "message": "Video uploaded successfully.",
                "video_id": video_id,
                "video_url": f"https://www.youtube.com/watch?v={video_id}",
                "title": title,
                "privacy_status": privacy_status,
            }, status=status.HTTP_201_CREATED)

        except HttpError:
            logger.exception("YouTube API upload failed")

            return Response(
                {"error": "YouTube rejected the upload. Check the server logs."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except Exception:
            logger.exception("YouTube video upload failed")

            return Response(
                {"error": "An unexpected error occurred during upload."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
