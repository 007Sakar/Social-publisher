
import os

from cryptography.fernet import Fernet
from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request


YOUTUBE_SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]

REDIRECT_URI = "http://127.0.0.1:8000/api/youtube/callback/"


def get_fernet():
    key = os.getenv("TOKEN_ENCRYPTION_KEY")

    if not key:
        raise ValueError("TOKEN_ENCRYPTION_KEY is missing from .env")

    return Fernet(key.encode())


def encrypt_token(token):
    if not token:
        return ""

    return get_fernet().encrypt(token.encode()).decode()


def decrypt_token(encrypted_token):
    if not encrypted_token:
        return ""

    return get_fernet().decrypt(encrypted_token.encode()).decode()


def get_google_client_config():
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET")

    if not client_id or not client_secret:
        raise ValueError("Google OAuth credentials are missing from .env")

    return {
        "web": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": [REDIRECT_URI],
        }
    }


def create_youtube_flow(state=None, code_verifier=None):
    flow = Flow.from_client_config(
        get_google_client_config(),
        scopes=YOUTUBE_SCOPES,
        state=state,
        code_verifier=code_verifier,
        autogenerate_code_verifier=True,
    )

    flow.redirect_uri = REDIRECT_URI

    return flow





def get_youtube_credentials(account):
    credentials = Credentials(
        token=decrypt_token(account.encrypted_access_token),
        refresh_token=decrypt_token(account.encrypted_refresh_token),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=os.getenv("GOOGLE_CLIENT_ID"),
        client_secret=os.getenv("GOOGLE_CLIENT_SECRET"),
        scopes=YOUTUBE_SCOPES,
    )

    if not credentials.token or credentials.expired:
        if not credentials.refresh_token:
            raise ValueError(
                "No refresh token available. Reconnect the YouTube account."
            )

        credentials.refresh(Request())

        account.encrypted_access_token = encrypt_token(credentials.token)
        account.token_expiry = credentials.expiry

        if credentials.refresh_token:
            account.encrypted_refresh_token = encrypt_token(
                credentials.refresh_token
            )

        account.save(update_fields=[
            "encrypted_access_token",
            "encrypted_refresh_token",
            "token_expiry",
            "updated_at",
        ])

    return credentials
