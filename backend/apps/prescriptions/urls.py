from django.urls import path
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from services.prescriptions import validate_prescription_upload


class PrescriptionUploadView(APIView):
    def post(self, request):
        try:
            validate_prescription_upload(
                mime_type=request.data.get("file_mime", ""),
                size_bytes=int(request.data.get("file_size_bytes", 0)),
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"status": "Uploaded"}, status=status.HTTP_201_CREATED)


urlpatterns = [
    path("prescriptions/", PrescriptionUploadView.as_view(), name="prescription-upload"),
]
