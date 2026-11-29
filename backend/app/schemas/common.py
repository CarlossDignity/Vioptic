# Created by Vioniqa
from pydantic import BaseModel

class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    store_name: str
    version: str
    environment: str

class MessageResponse(BaseModel):
    message: str
