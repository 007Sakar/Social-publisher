
import os
import secrets
import requests
import time
import logging

from io import BytesIO
from uuid import uuid4
from urllib.parse import urlencode

from PIL import Image, ImageOps

from django.conf import settings
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.contrib.auth import get_user_model
from django.shortcuts import redirect, get_object_or_404
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from .models import InstagramAccount, Media, ScheduledPost
from .models import InstagramAccount, Media, ScheduledPost

from .youtube_utils import encrypt_token
from .instagram_utils import (
    get_instagram_config,
    instagram_api_post,
    instagram_api_get,
)


logger = logging.getLogger(__name__)


# Convert PNG and WebP images into temporary JPEG files.
def prepare_instagram_image(media):
    with media.file.open("rb") as original_file:
        with Image.open(original_file) as image:
            image = ImageOps.exif_transpose(image)

            # Convert transparent images using a white background.
            if image.mode in ("RGBA", "LA") or "transparency" in image.info:
                image = image.convert("RGBA")
                background = Image.new("RGB", image.size, "white")
                background.paste(
                    image,
                    mask=image.getchannel("A")
                )
                image = background
            else:
                image = image.convert("RGB")

            output = BytesIO()
            image.save(
                output,
                format="JPEG",
                quality=90,
                optimize=True
            )

    temporary_name = f"instagram_temp/{uuid4().hex}.jpg"

    saved_name = media.file.storage.save(
        temporary_name,
        ContentFile(output.getvalue())
    )

    return saved_name


class InstagramConnectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            config = get_instagram_config()

            state = secrets.token_urlsafe(32)

            cache.set(
                f"instagram_oauth_state:{state}",
                request.user.id,
                timeout=600
            )

            params = {
                "client_id": config["app_id"],
                "redirect_uri": config["redirect_uri"],
                "config_id": config["configuration_id"],
                "response_type": "code",
                "override_default_response_type": "true",
                "state": state,
            }

            authorization_url = (
                f"https://www.facebook.com/dialog/oauth?"
                f"{urlencode(params)}"
            )

            return Response({
                "authorization_url": authorization_url
            })

        except Exception:
            logger.exception("Instagram connection initialization failed")

            return Response(
                {"error": "Unable to start Instagram connection."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class InstagramCallbackView(APIView):
    permission_classes = []

    def get(self, request):
        code = request.query_params.get("code")
        state = request.query_params.get("state")

        if not code or not state:
            return Response(
                {"error": "Instagram authorization was not completed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        cache_key = f"instagram_oauth_state:{state}"
        user_id = cache.get(cache_key)

        if not user_id:
            return Response(
                {"error": "Invalid or expired Instagram connection state."},
                status=status.HTTP_400_BAD_REQUEST
            )

        cache.delete(cache_key)

        try:
            config = get_instagram_config()

            token_response = requests.get(
                f"https://graph.facebook.com/{config['api_version']}/oauth/access_token",
                params={
                    "client_id": config["app_id"],
                    "client_secret": config["app_secret"],
                    "code": code,
                    "redirect_uri": config["redirect_uri"],
                },
                timeout=30
            )

            token_response.raise_for_status()
            token_data = token_response.json()

            access_token = token_data.get("access_token")

            if not access_token:
                return Response(
                    {"error": "Meta did not return an access token."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            business_response = requests.get(
                f"https://graph.facebook.com/{config['api_version']}/me",
                params={
                    "fields": "client_business_id",
                    "access_token": access_token,
                },
                timeout=30
            )

            business_response.raise_for_status()
            business_data = business_response.json()

            business_id = business_data.get("client_business_id")

            if not business_id:
                return Response(
                    {"error": "Could not identify the connected business portfolio."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            accounts_response = requests.get(
                f"https://graph.facebook.com/{config['api_version']}/me/assigned_instagram_accounts",
                params={
                    "fields": "id,username",
                    "access_token": access_token,
                },
                timeout=30
            )

            accounts_response.raise_for_status()
            accounts_data = accounts_response.json()

            instagram_accounts = accounts_data.get("data", [])

            user = get_user_model().objects.get(pk=user_id)

            encrypted_token = encrypt_token(access_token)

            saved_accounts = []

            for account in instagram_accounts:
                instagram_id = account.get("id")
                username = account.get("username")

                if not instagram_id or not username:
                    continue

                InstagramAccount.objects.update_or_create(
                    owner=user,
                    instagram_user_id=str(instagram_id),
                    defaults={
                        "username": username,
                        "encrypted_access_token": encrypted_token,
                        "business_id": str(business_id),
                        "configuration_id": config["configuration_id"],
                        "token_expiry": None,
                    }
                )

                saved_accounts.append(username)

            if not saved_accounts:
                return Response(
                    {"error": "No valid Instagram accounts could be saved."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            frontend_url = os.getenv(
                "FRONTEND_URL",
                "http://localhost:5173"
            ).rstrip("/")

            return redirect(f"{frontend_url}/?instagram=connected")

        except requests.RequestException as error:
            if error.response is not None:
                logger.error(
                    "META API STATUS: %s",
                    error.response.status_code
                )
                logger.error("META API ERROR: %s", error.response.text)
            else:
                logger.exception("Meta connection request failed")

            return Response(
                {"error": "Unable to communicate with Meta."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except get_user_model().DoesNotExist:
            return Response(
                {"error": "SocialFlow user was not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        except Exception:
            logger.exception("Instagram callback failed")

            return Response(
                {"error": "Instagram connection failed."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class InstagramStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        accounts = InstagramAccount.objects.filter(
            owner=request.user
        ).order_by("-connected_at")

        data = [
            {
                "id": account.id,
                "username": account.username,
                "instagram_user_id": account.instagram_user_id,
                "business_id": account.business_id,
                "connected_at": account.connected_at,
            }
            for account in accounts
        ]

        return Response(data)


class InstagramImagePublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        account_id = request.data.get("account_id")
        media_id = request.data.get("media_id")
        caption = request.data.get("caption", "")

        if not isinstance(caption, str):
            caption = ""

        caption = caption.strip()

        if not account_id or not media_id:
            return Response(
                {"error": "Instagram account and image are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(caption) > 2200:
            return Response(
                {"error": "Instagram caption cannot exceed 2200 characters."},
                status=status.HTTP_400_BAD_REQUEST
            )

        account = get_object_or_404(
            InstagramAccount,
            id=account_id,
            owner=request.user
        )

        media = get_object_or_404(
            Media,
            id=media_id,
            owner=request.user,
            media_type="image"
        )

        if not media.file:
            return Response(
                {"error": "The selected image has no file."},
                status=status.HTTP_400_BAD_REQUEST
            )

        image_extension = os.path.splitext(media.file.name)[1].lower()

        if image_extension not in (".jpg", ".jpeg", ".png", ".webp"):
            return Response(
                {"error": "Please select a JPG, PNG or WebP image."},
                status=status.HTTP_400_BAD_REQUEST
            )

        temporary_image_name = None
        storage = media.file.storage

        try:
            get_instagram_config()

            public_base_url = settings.PUBLIC_MEDIA_BASE_URL.rstrip("/")

            image_path = media.file.url

            if image_extension in (".png", ".webp"):
                temporary_image_name = prepare_instagram_image(media)
                image_path = storage.url(temporary_image_name)

            image_url = f"{public_base_url}/{image_path.lstrip('/')}"

            if not image_url.startswith("https://"):
                return Response(
                    {"error": "The image must have a public HTTPS URL."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # STEP 1: Create an Instagram media container.
            container = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media",
                {
                    "image_url": image_url,
                    "caption": caption,
                }
            )

            creation_id = container.get("id")

            if not creation_id:
                return Response(
                    {"error": "Meta did not create an image container."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # Wait for Instagram to finish processing the image.
            for attempt in range(10):
                container_status = instagram_api_get(
                    account,
                    creation_id,
                    {"fields": "status_code,status"}
                )

                processing_status = container_status.get("status_code")

                if processing_status == "FINISHED":
                    break

                if processing_status == "ERROR":
                    return Response(
                        {"error": "Instagram failed to process the image."},
                        status=status.HTTP_502_BAD_GATEWAY
                    )

                if attempt < 9:
                    time.sleep(2)

            else:
                return Response(
                    {"error": "Instagram image processing timed out. Please try again."},
                    status=status.HTTP_504_GATEWAY_TIMEOUT
                )

            # STEP 2: Publish the media container.
            published = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media_publish",
                {
                    "creation_id": creation_id,
                }
            )

            instagram_media_id = published.get("id")

            if not instagram_media_id:
                return Response(
                    {"error": "Meta did not return a published media ID."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # Save the successful publishing result.
            ScheduledPost.objects.create(
                owner=request.user,
                caption=caption,
                media=media,
                platforms=["instagram"],
                status="published",
                platform_results={
                    "instagram": {
                        "media_id": instagram_media_id,
                        "creation_id": creation_id,
                        "username": account.username,
                        "instagram_user_id": account.instagram_user_id,
                        "published_at": timezone.now().isoformat(),
                    }
                }
            )

            return Response(
                {
                    "message": "Image published successfully.",
                    "media_id": instagram_media_id,
                    "username": account.username,
                },
                status=status.HTTP_201_CREATED
            )

        except requests.RequestException:
            logger.exception("Instagram API request failed")

            return Response(
                {"error": "Instagram rejected the publishing request. Check the backend logs."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except Exception:
            logger.exception("Instagram image publishing failed")

            return Response(
                {"error": "An unexpected error occurred while publishing."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        finally:
            # Remove the temporary converted JPEG after the request.
            if temporary_image_name:
                try:
                    storage.delete(temporary_image_name)
                except Exception:
                    logger.exception("Could not delete temporary Instagram image")



class InstagramReelPublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        account_id = request.data.get("account_id")
        media_id = request.data.get("media_id")
        caption = request.data.get("caption", "")

        if not isinstance(caption, str):
            caption = ""

        caption = caption.strip()

        if not account_id or not media_id:
            return Response(
                {"error": "Instagram account and video are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(caption) > 2200:
            return Response(
                {"error": "Instagram caption cannot exceed 2200 characters."},
                status=status.HTTP_400_BAD_REQUEST
            )

        account = get_object_or_404(
            InstagramAccount,
            id=account_id,
            owner=request.user
        )

        media = get_object_or_404(
            Media,
            id=media_id,
            owner=request.user,
            media_type="video"
        )

        if not media.file:
            return Response(
                {"error": "The selected video has no file."},
                status=status.HTTP_400_BAD_REQUEST
            )

        video_extension = os.path.splitext(media.file.name)[1].lower()

        if video_extension not in (".mp4", ".mov"):
            return Response(
                {"error": "Instagram Reels currently supports MP4 and MOV videos."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            get_instagram_config()

            public_base_url = settings.PUBLIC_MEDIA_BASE_URL.rstrip("/")
            video_path = media.file.url

            video_url = (
                f"{public_base_url}/{video_path.lstrip('/')}"
            )

            if not video_url.startswith("https://"):
                return Response(
                    {"error": "The video must have a public HTTPS URL."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # STEP 1: Create an Instagram Reel container.
            container = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media",
                {
                    "media_type": "REELS",
                    "video_url": video_url,
                    "caption": caption,
                    "share_to_feed": "true",
                }
            )

            creation_id = container.get("id")

            if not creation_id:
                return Response(
                    {"error": "Meta did not create a Reel container."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # STEP 2: Wait for Instagram to process the video.
            for attempt in range(60):
                container_status = instagram_api_get(
                    account,
                    creation_id,
                    {"fields": "status_code,status"}
                )

                processing_status = container_status.get("status_code")

                if processing_status == "FINISHED":
                    break

                if processing_status in ("ERROR", "EXPIRED"):
                    return Response(
                        {
                            "error": "Instagram could not process the video.",
                            "details": container_status.get("status", "")
                        },
                        status=status.HTTP_502_BAD_GATEWAY
                    )

                if attempt < 59:
                    time.sleep(5)

            else:
                return Response(
                    {
                        "error": "Instagram video processing timed out. Please try again."
                    },
                    status=status.HTTP_504_GATEWAY_TIMEOUT
                )

            # STEP 3: Publish the Reel.
            published = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media_publish",
                {
                    "creation_id": creation_id,
                }
            )

            instagram_media_id = published.get("id")

            if not instagram_media_id:
                return Response(
                    {"error": "Meta did not return a published Reel ID."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # STEP 4: Save the successful publishing result.
            ScheduledPost.objects.create(
                owner=request.user,
                caption=caption,
                media=media,
                platforms=["instagram"],
                status="published",
                platform_results={
                    "instagram": {
                        "media_id": instagram_media_id,
                        "creation_id": creation_id,
                        "username": account.username,
                        "instagram_user_id": account.instagram_user_id,
                        "media_type": "REELS",
                        "published_at": timezone.now().isoformat(),
                    }
                }
            )

            return Response(
                {
                    "message": "Instagram Reel published successfully.",
                    "media_id": instagram_media_id,
                    "username": account.username,
                },
                status=status.HTTP_201_CREATED
            )

        except requests.RequestException:
            logger.exception("Instagram Reel publishing API request failed")

            return Response(
                {
                    "error": "Instagram rejected the Reel publishing request. Check the backend logs."
                },
                status=status.HTTP_502_BAD_GATEWAY
            )

        except Exception:
            logger.exception("Instagram Reel publishing failed")

            return Response(
                {
                    "error": "An unexpected error occurred while publishing the Reel."
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class InstagramCarouselPublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        account_id = request.data.get("account_id")
        media_ids = request.data.get("media_ids", [])
        caption = request.data.get("caption", "")

        if not isinstance(media_ids, list):
            return Response(
                {"error": "Please provide a list of image IDs."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(caption, str):
            caption = ""

        caption = caption.strip()

        if not account_id or not 2 <= len(media_ids) <= 10:
            return Response(
                {"error": "Select between 2 and 10 images for a carousel."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(set(map(str, media_ids))) != len(media_ids):
            return Response(
                {"error": "Duplicate images are not allowed."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(caption) > 2200:
            return Response(
                {"error": "Instagram caption cannot exceed 2200 characters."},
                status=status.HTTP_400_BAD_REQUEST
            )

        account = get_object_or_404(
            InstagramAccount,
            id=account_id,
            owner=request.user
        )

        media_items = list(
            Media.objects.filter(
                id__in=media_ids,
                owner=request.user,
                media_type="image"
            )
        )

        media_by_id = {str(item.id): item for item in media_items}

        if len(media_items) != len(media_ids):
            return Response(
                {"error": "One or more selected images are invalid."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Preserve the order selected by the user.
        media_items = [
            media_by_id[str(media_id)] for media_id in media_ids
        ]

        temporary_images = []
        storage = media_items[0].file.storage

        try:
            get_instagram_config()
            public_base_url = settings.PUBLIC_MEDIA_BASE_URL.rstrip("/")

            child_container_ids = []

            # STEP 1: Create one unpublished container per image.
            for media in media_items:
                if not media.file:
                    return Response(
                        {"error": f"Image '{media.title}' has no file."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                extension = os.path.splitext(media.file.name)[1].lower()

                if extension not in (".jpg", ".jpeg", ".png", ".webp"):
                    return Response(
                        {"error": "Carousel images must be JPG, PNG or WebP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                image_path = media.file.url

                if extension in (".png", ".webp"):
                    temporary_name = prepare_instagram_image(media)
                    temporary_images.append(temporary_name)
                    image_path = storage.url(temporary_name)

                image_url = (
                    f"{public_base_url}/{image_path.lstrip('/')}"
                )

                if not image_url.startswith("https://"):
                    return Response(
                        {"error": "All carousel images need public HTTPS URLs."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                child = instagram_api_post(
                    account,
                    f"{account.instagram_user_id}/media",
                    {
                        "image_url": image_url,
                        "is_carousel_item": "true"
                    }
                )

                child_id = child.get("id")

                if not child_id:
                    return Response(
                        {"error": "Instagram failed to create an image container."},
                        status=status.HTTP_502_BAD_GATEWAY
                    )

                child_container_ids.append(child_id)

            # STEP 2: Create the parent carousel container.
            carousel = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media",
                {
                    "media_type": "CAROUSEL",
                    "children": ",".join(child_container_ids),
                    "caption": caption
                }
            )

            carousel_id = carousel.get("id")

            if not carousel_id:
                return Response(
                    {"error": "Instagram failed to create the carousel."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # STEP 3: Wait for the carousel to finish processing.
            for attempt in range(30):
                carousel_status = instagram_api_get(
                    account,
                    carousel_id,
                    {"fields": "status_code,status"}
                )

                processing_status = carousel_status.get("status_code")

                if processing_status == "FINISHED":
                    break

                if processing_status in ("ERROR", "EXPIRED"):
                    return Response(
                        {
                            "error": "Instagram could not process the carousel.",
                            "details": carousel_status.get("status", "")
                        },
                        status=status.HTTP_502_BAD_GATEWAY
                    )

                if attempt < 29:
                    time.sleep(2)

            else:
                return Response(
                    {"error": "Carousel processing timed out. Please try again."},
                    status=status.HTTP_504_GATEWAY_TIMEOUT
                )

            # STEP 4: Publish the carousel.
            published = instagram_api_post(
                account,
                f"{account.instagram_user_id}/media_publish",
                {"creation_id": carousel_id}
            )

            instagram_media_id = published.get("id")

            if not instagram_media_id:
                return Response(
                    {"error": "Meta did not return a published carousel ID."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

            # STEP 5: Save the published carousel.
            ScheduledPost.objects.create(
                owner=request.user,
                caption=caption,
                media=media_items[0],
                platforms=["instagram"],
                status="published",
                platform_results={
                    "instagram": {
                        "media_id": instagram_media_id,
                        "creation_id": carousel_id,
                        "child_container_ids": child_container_ids,
                        "image_media_ids": [item.id for item in media_items],
                        "username": account.username,
                        "instagram_user_id": account.instagram_user_id,
                        "media_type": "CAROUSEL",
                        "published_at": timezone.now().isoformat()
                    }
                }
            )

            return Response(
                {
                    "message": "Instagram carousel published successfully.",
                    "media_id": instagram_media_id,
                    "username": account.username,
                    "image_count": len(media_items)
                },
                status=status.HTTP_201_CREATED
            )

        except requests.RequestException:
            logger.exception("Instagram carousel publishing API request failed")

            return Response(
                {"error": "Instagram rejected the carousel publishing request. Check backend logs."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except Exception:
            logger.exception("Instagram carousel publishing failed")

            return Response(
                {"error": "An unexpected error occurred while publishing the carousel."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        finally:
            for temporary_name in temporary_images:
                try:
                    storage.delete(temporary_name)
                except Exception:
                    logger.exception("Could not delete temporary carousel image")
