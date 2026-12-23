import os
os.environ["DATABASE_URL"] = "sqlite:///./test_food.db"
import pytest
from fastapi.testclient import TestClient
from main import app
from database import Base, engine
IDLI = {"name": "Idli", "category": "south-indian", "price": 40}
@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    Base.metadata.drop_all(bind=engine)
def login(client, email, password):
    form = {"username": email, "password": password}
    r = client.post("/auth/login", data=form)
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
def test_home(client):
    assert client.get("/").status_code == 200
def test_menu_is_public_and_seeded(client):
    r = client.get("/menu")
    assert r.status_code == 200 and len(r.json()) == 4
    assert len(client.get("/menu?category=pizza").json()) == 1
def test_missing_item_gives_404(client):
    assert client.get("/menu/999").status_code == 404
def test_customer_cannot_edit_menu(client):
    user = {"name": "Ravi", "email": "ravi@x.com", "password": "secret1"}
    client.post("/auth/register", json=user)
    h = login(client, "ravi@x.com", "secret1")
    r = client.post("/menu", json=IDLI, headers=h)
    assert r.status_code == 403
def test_admin_menu_crud(client):
    h = login(client, "admin@food.com", "admin123")
    r = client.post("/menu", json=IDLI, headers=h)
    assert r.status_code == 201
    item_id = r.json()["id"]
    r = client.patch(f"/menu/{item_id}", json={"price": 45}, headers=h)
    assert r.json()["price"] == 45
    assert client.delete(f"/menu/{item_id}", headers=h).status_code == 204
def test_validation_error(client):
    h = login(client, "admin@food.com", "admin123")
    bad = {"name": "X", "category": "a", "price": -5}
    assert client.post("/menu", json=bad, headers=h).status_code == 422
def test_order_flow(client):
    h = login(client, "ravi@x.com", "secret1")
    admin = login(client, "admin@food.com", "admin123")
    order = {"items": [{"item_id": 1, "quantity": 2}, {"item_id": 4, "quantity": 1}]}
    assert client.post("/orders", json=order).status_code == 401   # no token
    r = client.post("/orders", json=order, headers=h)
    assert r.status_code == 201 and r.json()["total"] == 478
    order_id = r.json()["id"]
    assert len(client.get("/orders/me", headers=h).json()) == 1
    url = f"/orders/{order_id}/status"
    r = client.patch(url, json={"status": "preparing"}, headers=admin)
    assert r.json()["status"] == "preparing"
    r = client.patch(url, json={"status": "flying"}, headers=admin)
    assert r.status_code == 400
    unknown = {"items": [{"item_id": 999, "quantity": 1}]}
    assert client.post("/orders", json=unknown, headers=h).status_code == 400