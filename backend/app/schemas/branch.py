# Created by Vioniqa
from typing import Optional

from pydantic import BaseModel, ConfigDict

class BranchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    address: Optional[str] = None
    phone: Optional[str] = None
    is_active: bool
