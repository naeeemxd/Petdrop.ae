import os
from functools import lru_cache
import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import firestore as fb_firestore


@lru_cache(maxsize=1)
def get_firebase_app():
    if firebase_admin._apps:
        return firebase_admin.get_app()
    project_id = os.getenv("FIREBASE_PROJECT_ID", "spherical-broker-hq7xb")
    return firebase_admin.initialize_app(options={"projectId": project_id})


def get_firestore_client():
    app = get_firebase_app()
    database_id = os.getenv("FIRESTORE_DATABASE_ID", "(default)")
    return fb_firestore.client(app=app, database_id=database_id)


def verify_id_token(id_token: str) -> dict:
    get_firebase_app()
    return fb_auth.verify_id_token(id_token)
