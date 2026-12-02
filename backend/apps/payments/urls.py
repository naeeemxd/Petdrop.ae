from django.urls import path
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from services.payments import verify_gateway_webhook


class PaymentWebhookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        sig = request.META.get("HTTP_X_PETDROP_SIGNATURE", "")
        if not verify_gateway_webhook(request.body, sig):
            return Response({"detail": "Invalid signature."}, status=status.HTTP_403_FORBIDDEN)
        return Response({"received": True})


urlpatterns = [
    path("payments/webhook/", PaymentWebhookView.as_view(), name="payment-webhook"),
]
