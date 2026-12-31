"""Music folders: playing songs from where they are."""

from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.api.schemas.folders import (
    AddFilesRequest,
    AddFolderRequest,
    ChooseRequest,
    ChooseResponse,
    CopiesResponse,
    FreedResponse,
    MusicFolderResponse,
    MusicFoldersResponse,
    RemoveFolderResponse,
    ScanResponse,
)
from app.config import settings
from app.database.connection import get_db
from app.database.models import MusicFolder, Track
from app.services import file_dialog, folder_service

OWN_HOSTS = {"localhost", "127.0.0.1", "::1"}


def _own_page_only(request: Request) -> None:
    """Keep other websites from opening windows or adding files through the browser."""
    origin = request.headers.get("origin")
    if origin and origin not in settings.CORS_ORIGINS and urlsplit(origin).hostname not in OWN_HOSTS:
        raise HTTPException(status_code=403, detail="Only AutoMix itself may do this.")


router = APIRouter(prefix="/api/folders", tags=["folders"], dependencies=[Depends(_own_page_only)])


@router.get("", response_model=MusicFoldersResponse)
def list_folders(db: Session = Depends(get_db)) -> MusicFoldersResponse:
    """List the music folders, the latest scan, and the copies AutoMix keeps."""
    tracks = db.query(Track).all()
    copies = [track.file_size for track in tracks if track.copy_path.is_file()]
    spare = [path.stat().st_size for path in folder_service.spare_copies(db)]
    return MusicFoldersResponse(
        folders=[
            MusicFolderResponse(
                id=folder.id,
                path=folder.path,
                song_count=sum(track.linked and track.audio_path.is_relative_to(folder.path) for track in tracks),
                available=folder.exists,
            )
            for folder in db.query(MusicFolder).order_by(MusicFolder.path).all()
        ],
        scan=ScanResponse(**vars(folder_service.progress)),
        copies=CopiesResponse(count=len(copies), bytes=sum(copies), spare_count=len(spare), spare_bytes=sum(spare)),
    )


@router.post("", response_model=MusicFolderResponse, status_code=201)
def add_folder(payload: AddFolderRequest, db: Session = Depends(get_db)) -> MusicFolderResponse:
    """Add a folder. Its songs appear as they are found, and nothing is copied."""
    try:
        folder = folder_service.add_folder(db, payload.path)
    except folder_service.FolderError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return MusicFolderResponse(id=folder.id, path=folder.path, song_count=0, available=True)


@router.post("/files", status_code=202)
def add_files(payload: AddFilesRequest, db: Session = Depends(get_db)) -> dict[str, int]:
    """Add single songs. They are played from where they are."""
    try:
        folder_service.add_files(db, payload.paths)
    except folder_service.FolderError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"count": len(payload.paths)}


@router.post("/choose", response_model=ChooseResponse)
def choose(payload: ChooseRequest) -> ChooseResponse:
    """Show the system's window for choosing a folder or songs, and wait for the answer."""
    try:
        return ChooseResponse(paths=file_dialog.choose(payload.kind))
    except file_dialog.DialogUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/scan", status_code=202)
def scan() -> dict[str, bool]:
    """Look through the folders for new, changed and missing songs."""
    folder_service.request_scan()
    return {"running": True}


@router.delete("/copies", response_model=FreedResponse)
def delete_copies(db: Session = Depends(get_db)) -> FreedResponse:
    """Delete copies of songs that are now played from the user's own, identical file."""
    count, freed = folder_service.delete_spare_copies(db)
    return FreedResponse(count=count, bytes=freed)


@router.delete("/{folder_id}", response_model=RemoveFolderResponse)
def remove_folder(folder_id: int, db: Session = Depends(get_db)) -> RemoveFolderResponse:
    """Take a folder and its songs out of the library. The files stay as they are."""
    folder = db.get(MusicFolder, folder_id)
    if not folder:
        raise HTTPException(status_code=404, detail="This folder is not in your library.")
    return RemoveFolderResponse(removed=folder_service.remove_folder(db, folder))
