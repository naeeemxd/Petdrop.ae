from django.urls import path
from rest_framework.response import Response
from rest_framework.views import APIView
from core.authentication import HasStaffRole


class AdminDashboardPermission(HasStaffRole):
    allowed_roles = ("SUPER_ADMIN", "STORE_MANAGER", "INVENTORY_MANAGER", "ORDER_MANAGER")


class AdminDashboardView(APIView):
    permission_classes = [AdminDashboardPermission]

    def get(self, request):
        return Response({"role": request.user.role, "status": "authorized"})


urlpatterns = [
    path("dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"),
]
