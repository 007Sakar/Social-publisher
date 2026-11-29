
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.models import User
from rest_framework import serializers


# ==========================================
# REGISTRATION SERIALIZER
# ==========================================

class RegisterSerializer(serializers.ModelSerializer):

    password = serializers.CharField(
        write_only=True,
        min_length=8
    )

    password2 = serializers.CharField(
        write_only=True
    )

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'password',
            'password2'
        ]

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return value

    def validate(self, attrs):
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError({
                'password2': "Passwords do not match."
            })

        return attrs

    def create(self, validated_data):
        validated_data.pop('password2')

        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password']
        )

        return user


# ==========================================
# LOGIN SERIALIZER
# ==========================================

class LoginSerializer(serializers.Serializer):

    username = serializers.CharField()

    password = serializers.CharField(
        write_only=True
    )

    def validate(self, attrs):
        from django.contrib.auth import authenticate

        user = authenticate(
            username=attrs['username'],
            password=attrs['password']
        )

        if not user:
            raise serializers.ValidationError(
                "Invalid username or password."
            )

        attrs['user'] = user

        return attrs

class ChangePasswordSerializer(serializers.Serializer):

    current_password = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True
    )

    new_password = serializers.CharField(
        write_only=True
    )

    confirm_password = serializers.CharField(
        write_only=True
    )

    def validate(self, data):
        user = self.context['request'].user

        if user.has_usable_password():
            if not data.get('current_password'):
                raise serializers.ValidationError({
                    'current_password': 'Current password is required.'
                })

            if not user.check_password(data['current_password']):
                raise serializers.ValidationError({
                    'current_password': 'Your current password is incorrect.'
                })

            if data['current_password'] == data['new_password']:
                raise serializers.ValidationError({
                    'new_password': 'Your new password must be different.'
                })

        if data['new_password'] != data['confirm_password']:
            raise serializers.ValidationError({
                'confirm_password': 'The new passwords do not match.'
            })

        validate_password(data['new_password'], user)

        return data

    def save(self):
        user = self.context['request'].user

        user.set_password(
            self.validated_data['new_password']
        )

        user.save()

        return user