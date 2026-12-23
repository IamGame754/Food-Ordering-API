
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field
# ---------- Menu ---------
class MenuItemCreate(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    category: str
    price: float = Field(gt=0)
    available: bool = True
class MenuItemUpdate(BaseModel):
    """Used by PATCH: every field is optional."""
    name: str | None = Field(default=None, min_length=2, max_length=50)
    category: str | None = None
    price: float | None = Field(default=None, gt=0)
    available: bool | None = None
class MenuItemOut(MenuItemCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)
# ---------- Users and auth ---------
class UserCreate(BaseModel):
    name: str = Field(min_length=2)
    email: str
    password: str = Field(min_length=6)
class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    model_config = ConfigDict(from_attributes=True)
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
# ---------- Orders ---------
class OrderLineIn(BaseModel):
    item_id: int
    quantity: int = Field(gt=0)
class OrderCreate(BaseModel):
    items: list[OrderLineIn] = Field(min_length=1)
class OrderLineOut(BaseModel):
    item_id: int
    quantity: int
    model_config = ConfigDict(from_attributes=True)
class OrderOut(BaseModel):
    id: int
    status: str
    total: float
    created_at: datetime
    items: list[OrderLineOut]
    model_config = ConfigDict(from_attributes=True)
class StatusUpdate(BaseModel):
    status: str