from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.api.helpers import link_to_read
from app.core.db import get_session
from app.models import Link
from app.schemas import LinkRead, LinkUpdate

router = APIRouter(prefix="/links", tags=["links"])


def _get_link_or_404(session: Session, link_id: int) -> Link:
    link = session.get(Link, link_id)
    if link is None:
        raise HTTPException(status_code=404, detail="Link not found")
    return link


@router.patch("/{link_id}", response_model=LinkRead)
def update_link(
    link_id: int, payload: LinkUpdate, session: Session = Depends(get_session)
) -> LinkRead:
    link = _get_link_or_404(session, link_id)
    link.weight = payload.weight
    session.add(link)
    session.commit()
    session.refresh(link)
    return link_to_read(link)


@router.delete("/{link_id}", status_code=204)
def delete_link(link_id: int, session: Session = Depends(get_session)) -> None:
    link = _get_link_or_404(session, link_id)
    session.delete(link)
    session.commit()
