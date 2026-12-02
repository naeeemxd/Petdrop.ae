from django.urls import path
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from firebase.client import get_firestore_client


class ProductListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        db = get_firestore_client()
        docs = db.collection("products").where("published", "==", True).limit(50).stream()
        items = [{"id": d.id, **d.to_dict()} for d in docs]
        return Response({"count": len(items), "results": items})


urlpatterns = [
    path("products/", ProductListView.as_view(), name="product-list"),
]
