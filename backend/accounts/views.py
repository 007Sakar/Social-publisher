
from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes, force_str
from django.core.mail import send_mail
from django.conf import settings

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework.authtoken.models import Token

from .serializers import (
    RegisterSerializer,
    LoginSerializer,
    ChangePasswordSerializer
)


GOOGLE_CLIENT_ID = "523529256791-0ivc9lul1khjir70tn1amv6ah33u6ge0.apps.googleusercontent.com"


# ==========================================
# REGISTER VIEW
# ==========================================

class RegisterView(generics.CreateAPIView):

    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)

        user_id = response.data['id']

        token, created = Token.objects.get_or_create(
            user_id=user_id
        )

        response.data['token'] = token.key

        return response


# ==========================================
# LOGIN VIEW
# ==========================================

class LoginView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)

        if serializer.is_valid():
            user = serializer.validated_data['user']

            token, created = Token.objects.get_or_create(
                user=user
            )

            return Response({
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'token': token.key
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


# ==========================================
# GOOGLE LOGIN VIEW
# ==========================================

class GoogleLoginView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):
        credential = request.data.get('credential')

        if not credential:
            return Response(
                {'error': 'Google credential is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            google_user = id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                GOOGLE_CLIENT_ID
            )

            if not google_user.get('email_verified'):
                return Response(
                    {'error': 'Google email is not verified.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            email = google_user.get('email', '').lower()

            if not email:
                return Response(
                    {'error': 'Google account has no email address.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            user = User.objects.filter(
                email__iexact=email
            ).first()

            if not user:
                username = email.split('@')[0][:100]

                if User.objects.filter(username=username).exists():
                    username = f"{username}_{google_user['sub'][-6:]}"

                user = User.objects.create_user(
                    username=username,
                    email=email
                )

            token, created = Token.objects.get_or_create(
                user=user
            )

            return Response({
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'token': token.key
            })

        except ValueError:
            return Response(
                {'error': 'Invalid Google credential.'},
                status=status.HTTP_400_BAD_REQUEST
            )


# ==========================================
# LOGOUT VIEW
# ==========================================

class LogoutView(APIView):

    def post(self, request):
        request.user.auth_token.delete()

        return Response({
            'message': 'Successfully logged out.'
        })


# ==========================================
# PROFILE VIEW
# ==========================================

class ProfileView(APIView):

    def get(self, request):
        user = request.user

        return Response({
    'id': user.id,
    'username': user.username,
    'email': user.email,
    'date_joined': user.date_joined,
    'has_password': user.has_usable_password()
})


# ==========================================
# CHANGE PASSWORD VIEW
# ==========================================

class ChangePasswordView(APIView):

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={'request': request}
        )

        if serializer.is_valid():
            serializer.save()

            return Response({
                'message': 'Password changed successfully.'
            })

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )


# ==========================================
# FORGOT PASSWORD VIEW
# ==========================================

class ForgotPasswordView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get('email', '').strip()

        if email:
            user = User.objects.filter(
                email__iexact=email,
                is_active=True
            ).first()

            if user:
                uid = urlsafe_base64_encode(force_bytes(user.pk))

                token = default_token_generator.make_token(user)

                reset_link = (
                    f"http://localhost:5173/reset-password/"
                    f"?uid={uid}&token={token}"
                )

                send_mail(
                    subject="Reset your SocialFlow password",
                    message=(
                        f"Hello {user.username},\n\n"
                        "We received a request to reset your SocialFlow password.\n\n"
                        f"Click this link to reset it:\n{reset_link}\n\n"
                        "If you did not request this, you can ignore this email."
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=False,
                )

        return Response({
            'message': (
                'If an account with that email exists, '
                'a password reset link has been sent.'
            )
        })


# ==========================================
# RESET PASSWORD VIEW
# ==========================================

class ResetPasswordView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):
        uid = request.data.get('uid')
        token = request.data.get('token')
        new_password = request.data.get('new_password')
        confirm_password = request.data.get('confirm_password')

        if not all([uid, token, new_password, confirm_password]):
            return Response(
                {'error': 'All fields are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_password != confirm_password:
            return Response(
                {'error': 'Passwords do not match.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response(
                {'error': 'Invalid or expired reset link.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not default_token_generator.check_token(user, token):
            return Response(
                {'error': 'Invalid or expired reset link.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from django.contrib.auth.password_validation import validate_password

        try:
            validate_password(new_password, user)
        except Exception as error:
            return Response(
                {'error': list(error.messages)},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()

        return Response({
            'message': 'Your password has been reset successfully.'
        })