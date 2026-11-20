"""Test playlist CRUD endpoints."""

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_create_and_get_playlist():
    """Test creating a playlist and retrieving it."""
    # Create
    create_res = client.post(
        "/api/playlists",
        json={"name": "Test DJ Set", "description": "High energy test mix"},
    )
    assert create_res.status_code == 201
    playlist = create_res.json()
    assert playlist["name"] == "Test DJ Set"
    playlist_id = playlist["id"]

    # List
    list_res = client.get("/api/playlists")
    assert list_res.status_code == 200
    assert list_res.json()["total"] >= 1

    # Detail
    detail_res = client.get(f"/api/playlists/{playlist_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["name"] == "Test DJ Set"
    assert "tracks" in detail_res.json()

    # Try removing non-existent track
    del_track_res = client.delete(f"/api/playlists/{playlist_id}/tracks/99999")
    assert del_track_res.status_code == 404

    # Delete
    del_res = client.delete(f"/api/playlists/{playlist_id}")
    assert del_res.status_code == 200
