from django.urls import path
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from services.checkout import create_atomic_order


class CheckoutValidateView(APIView):
    def post(self, request):
        try:
            order = create_atomic_order(
                user_id=request.user.uid,
                customer_snapshot=request.data.get("customer_snapshot", {}),
                shipping_address_snapshot=request.data.get("shipping_address_snapshot", {}),
                cart_items=request.data.get("items", []),
                delivery_method=request.data.get("delivery_method", "standard"),
                payment_method=request.data.get("payment_method", "cod"),
                idempotency_key=request.data.get("idempotency_key", ""),
                coupon_code=request.data.get("coupon_code"),
                prescription_id=request.data.get("prescription_id"),
            )
            return Response(order, status=status.HTTP_201_CREATED)
        except PermissionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


urlpatterns = [
    path("checkout/", CheckoutValidateView.as_view(), name="checkout"),
]
