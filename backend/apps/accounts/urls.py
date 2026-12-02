from django.urls import path
from rest_framework.response import Response
from rest_framework.views import APIView


class AuthMeView(APIView):
    def get(self, request):
        return Response(
            {
                "uid": request.user.uid,
                "email": request.user.email,
                "email_verified": request.user.email_verified,
                "role": request.user.role,
            }
        )


urlpatterns = [
    path("me/", AuthMeView.as_view(), name="auth-me"),
]
