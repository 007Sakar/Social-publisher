
import os

from .youtube_utils import encrypt_token, decrypt_token


def get_instagram_config():
    app_id = os.getenv("META_APP_ID")
    app_secret = os.getenv("META_APP_SECRET")
    configuration_id = os.getenv("META_LOGIN_CONFIGURATION_ID")
    redirect_uri = os.getenv("META_REDIRECT_URI")
    api_version = os.getenv("META_GRAPH_API_VERSION")

    required = {
        "META_APP_ID": app_id,
        "META_APP_SECRET": app_secret,
        "META_LOGIN_CONFIGURATION_ID": configuration_id,
        "META_REDIRECT_URI": redirect_uri,
        "META_GRAPH_API_VERSION": api_version,
    }

    missing = [
        name for name, value in required.items()
        if not value
    ]

    if missing:
        raise ValueError(
            "Missing Meta configuration: " + ", ".join(missing)
        )

    return {
        "app_id": app_id,
        "app_secret": app_secret,
        "configuration_id": configuration_id,
        "redirect_uri": redirect_uri,
        "api_version": api_version,
    }


import requests


def get_instagram_access_token(account):
    return decrypt_token(account.encrypted_access_token)


def get_instagram_api_url(config, endpoint):
    return (
        f"https://graph.facebook.com/"
        f"{config['api_version']}/{endpoint}"
    )
def instagram_api_post(account, endpoint, data=None):
    config = get_instagram_config()

    url = get_instagram_api_url(config, endpoint)

    payload = data.copy() if data else {}

    payload["access_token"] = get_instagram_access_token(account)

    response = requests.post(
        url,
        data=payload,
        timeout=60
    )

    response.raise_for_status()

    return response.json()

def instagram_api_get(account, endpoint, params=None):
    config = get_instagram_config()

    url = get_instagram_api_url(config, endpoint)

    query_params = params.copy() if params else {}

    query_params["access_token"] = get_instagram_access_token(account)

    response = requests.get(
        url,
        params=query_params,
        timeout=60
    )

    response.raise_for_status()

    return response.json()