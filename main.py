import os
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
import models
import schemas
from auth import (create_token, get_current_user, hash_password,
                  require_admin, verify_password)
from database import Base, SessionLocal, engine, get_db
VALID_STATUSES = ["placed", "preparing", "delivered", "cancelled"]
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs once at startup: create tables and seed starter data."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    if not db.query(models.User).filter_by(role="admin").first():
        db.add(models.User(name="Admin", email="admin@food.com",
                           hashed_password=hash_password("admin123"),
                           role="admin"))
    if db.query(models.MenuItem).count() == 0:
        db.add_all([
            models.MenuItem(name="Margherita Pizza", category="pizza", price=199),
            models.MenuItem(name="Veg Burger", category="burger", price=99),
            models.MenuItem(name="Masala Dosa", category="south-indian", price=70),
            models.MenuItem(name="Cold Coffee", category="drinks", price=80),
        ])
    db.commit()
    db.close()
    yield
app = FastAPI(
    title="Food Ordering API",
    description="A simple food ordering backend built with FastAPI",
    version="1.0.0",
    lifespan=lifespan,
)
@app.get("/")
def home():
    return {"message": "Welcome to the Food Ordering API", "docs": "/docs"}
# ======================= MENU =======================
@app.get("/menu", response_model=list[schemas.MenuItemOut])
def list_menu(category: str | None = None,
              available: bool | None = None,
              db: Session = Depends(get_db)):
    query = db.query(models.MenuItem)
    if category:
        query = query.filter(models.MenuItem.category == category)
    if available is not None:
        query = query.filter(models.MenuItem.available == available)
    return query.all()
@app.get("/menu/{item_id}", response_model=schemas.MenuItemOut)
def get_menu_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(models.MenuItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    return item
@app.post("/menu", response_model=schemas.MenuItemOut, status_code=201)
def create_menu_item(data: schemas.MenuItemCreate,
                     db: Session = Depends(get_db),
                     admin: models.User = Depends(require_admin)):
    item = models.MenuItem(**data.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item
@app.put("/menu/{item_id}", response_model=schemas.MenuItemOut)
def replace_menu_item(item_id: int, data: schemas.MenuItemCreate,
                      db: Session = Depends(get_db),
                      admin: models.User = Depends(require_admin)):
    item = db.get(models.MenuItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    for field, value in data.model_dump().items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item
@app.patch("/menu/{item_id}", response_model=schemas.MenuItemOut)
def update_menu_item(item_id: int, data: schemas.MenuItemUpdate,
                     db: Session = Depends(get_db),
                     admin: models.User = Depends(require_admin)):
    item = db.get(models.MenuItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item
@app.delete("/menu/{item_id}", status_code=204)
def delete_menu_item(item_id: int,
                     db: Session = Depends(get_db),
                     admin: models.User = Depends(require_admin)):
    item = db.get(models.MenuItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Menu item not found")
    db.delete(item)
    db.commit()
# ======================= AUTH =======================
@app.post("/auth/register", response_model=schemas.UserOut, status_code=201)
def register(data: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.query(models.User).filter_by(email=data.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = models.User(name=data.name, email=data.email,
                       hashed_password=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
@app.post("/auth/login", response_model=schemas.Token)
def login(form: OAuth2PasswordRequestForm = Depends(),
          db: Session = Depends(get_db)):
    # OAuth2 forms call the email field "username"
    user = db.query(models.User).filter_by(email=form.username).first()
    if user is None or not verify_password(form.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Wrong email or password")
    return schemas.Token(access_token=create_token(user.id))
@app.get("/users/me", response_model=schemas.UserOut)
def read_me(user: models.User = Depends(get_current_user)):
    return user
# ======================= ORDERS =======================
@app.post("/orders", response_model=schemas.OrderOut, status_code=201)
def place_order(data: schemas.OrderCreate,
                db: Session = Depends(get_db),
                user: models.User = Depends(get_current_user)):
    order = models.Order(user_id=user.id)
    total = 0.0
    for line in data.items:
        item = db.get(models.MenuItem, line.item_id)
        if item is None or not item.available:
            raise HTTPException(status_code=400,
                                detail=f"Item {line.item_id} is not available")
        total += item.price * line.quantity
        order.items.append(models.OrderItem(item_id=item.id,
                                            quantity=line.quantity))
    order.total = total
    db.add(order)
    db.commit()
    db.refresh(order)
    return order
@app.get("/orders/me", response_model=list[schemas.OrderOut])
def my_orders(db: Session = Depends(get_db),
              user: models.User = Depends(get_current_user)):
    return db.query(models.Order).filter_by(user_id=user.id).all()
@app.patch("/orders/{order_id}/status", response_model=schemas.OrderOut)
def update_status(order_id: int, data: schemas.StatusUpdate,
                  db: Session = Depends(get_db),
                  admin: models.User = Depends(require_admin)):
    if data.status not in VALID_STATUSES:
        raise HTTPException(status_code=400,
                            detail=f"Status must be one of {VALID_STATUSES}")
    order = db.get(models.Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    order.status = data.status
    db.commit()
    db.refresh(order)
    return order


_FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "frontend")
if os.path.isdir(_FRONTEND_DIR):
    app.mount("/ui", StaticFiles(directory=_FRONTEND_DIR, html=True), name="ui")