"""Music folder request and response schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class MusicFolderResponse(BaseModel):
    """A folder whose songs belong to the library."""

    id: int
    path: str
    song_count: int
    # False while it is gone, or on a drive that is not connected
    available: bool


class ScanResponse(BaseModel):
    """The running search through the folders, or the result of the last one."""

    running: bool
    done: int
    total: int
    added: int
    linked: int
    unsupported: int
    unreadable: int
    too_long: int


class CopiesResponse(BaseModel):
    """Songs that AutoMix keeps a copy of, and those it no longer needs one of."""

    count: int
    bytes: int
    spare_count: int
    spare_bytes: int


class MusicFoldersResponse(BaseModel):
    """Where the library's songs are."""

    folders: list[MusicFolderResponse]
    scan: ScanResponse
    copies: CopiesResponse


class AddFolderRequest(BaseModel):
    """A folder to add."""

    path: str = Field(max_length=1000)


class AddFilesRequest(BaseModel):
    """Single songs to add."""

    paths: list[str] = Field(min_length=1, max_length=5000)


class ChooseRequest(BaseModel):
    """What to let the user choose."""

    kind: Literal["folder", "files"]


class ChooseResponse(BaseModel):
    """What was chosen; empty if the window was closed."""

    paths: list[str]


class RemoveFolderResponse(BaseModel):
    """What removing a folder did."""

    removed: int


class FreedResponse(BaseModel):
    """What deleting copies did."""

    count: int
    bytes: int
