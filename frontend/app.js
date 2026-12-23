const API_BASE = "";

const state = {
  token: localStorage.getItem("instafood_token") || "",
  user: null,
  menu: [],
  cart: loadCart(),
  category: "",
  search: "",
  availableOnly: false,
};

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem("instafood_cart") || "[]");
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("instafood_cart", JSON.stringify(state.cart));
  renderCartBadge();
}

function showBanner(message) {
  const banner = document.getElementById("status-banner");
  banner.textContent = message;
  banner.hidden = false;
  clearTimeout(showBanner._timer);
  showBanner._timer = setTimeout(() => {
    banner.hidden = true;
  }, 4000);
}

async function apiFetch(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (state.token) {
    headers.set("Authorization", `Bearer ${state.token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

/* ---------- Theme Toggle (System / Light / Dark) ---------- */
function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const toggleBtn = document.getElementById("theme-toggle");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  toggleBtn.addEventListener("click", () => {
    const current = meta.content;
    const isCurrentlyDark =
      current === "dark" || (current === "light dark" && systemDark.matches);
    const target = isCurrentlyDark ? "light" : "dark";
    const systemMatchesTarget =
      (target === "dark" && systemDark.matches) ||
      (target === "light" && !systemDark.matches);

    try {
      if (systemMatchesTarget) {
        localStorage.removeItem("color-scheme");
        meta.content = "light dark";
      } else {
        localStorage.setItem("color-scheme", target);
        meta.content = target;
      }
    } catch {
      meta.content = target;
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") {
      meta.content =
        e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
    }
  });
}

/* ---------- Dialog Light-Dismiss Fallback ---------- */
function initDialogFallbacks() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e)) dialog.close();
    });
  }
}

/* ---------- Auth ---------- */
async function loadCurrentUser() {
  if (!state.token) {
    state.user = null;
    renderAuthArea();
    return;
  }
  try {
    state.user = await apiFetch("/users/me");
  } catch {
    state.token = "";
    state.user = null;
    localStorage.removeItem("instafood_token");
  }
  renderAuthArea();
}

function renderAuthArea() {
  const area = document.getElementById("auth-area");
  const addBtn = document.getElementById("admin-add-item-btn");
  const adminBar = document.getElementById("admin-status-form");
  area.replaceChildren();

  const isAdmin = state.user?.role === "admin";
  addBtn.hidden = !isAdmin;
  adminBar.hidden = !isAdmin;

  if (state.user) {
    const pill = document.createElement("span");
    pill.className = "user-pill";
    pill.textContent = `${state.user.name} (${state.user.role})`;

    const outBtn = document.createElement("button");
    outBtn.type = "button";
    outBtn.className = "btn btn-ghost btn-sm";
    outBtn.textContent = "Sign out";
    outBtn.addEventListener("click", () => {
      state.token = "";
      state.user = null;
      localStorage.removeItem("instafood_token");
      renderAuthArea();
      renderMenu();
      renderOrders();
      showBanner("Signed out.");
    });

    area.append(pill, outBtn);
  } else {
    const inBtn = document.createElement("button");
    inBtn.type = "button";
    inBtn.id = "auth-open-btn";
    inBtn.className = "btn btn-primary";
    inBtn.textContent = "Sign in";
    inBtn.addEventListener("click", () => {
      document.getElementById("auth-dialog").showModal();
    });
    area.append(inBtn);
  }
}

/* ---------- Menu ---------- */
async function loadMenu() {
  const params = new URLSearchParams();
  if (state.category) params.set("category", state.category);
  if (state.availableOnly) params.set("available", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  state.menu = await apiFetch(`/menu${qs}`);
  renderCategoryChips();
  renderMenu();
}

function renderCategoryChips() {
  const container = document.getElementById("category-filters");
  const known = new Set(["", ...state.menu.map((m) => m.category)]);
  if (state.category) known.add(state.category);

  // Only rebuild from full list when unfiltered so all categories remain visible
  if (state.category || state.availableOnly) {
    for (const btn of container.querySelectorAll(".chip")) {
      btn.classList.toggle("is-active", btn.dataset.category === state.category);
    }
    return;
  }

  container.replaceChildren();
  for (const cat of known) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${state.category === cat ? " is-active" : ""}`;
    btn.dataset.category = cat;
    btn.textContent = cat || "All";
    btn.addEventListener("click", () => {
      state.category = cat;
      loadMenu();
    });
    container.append(btn);
  }
}

function renderMenu() {
  const grid = document.getElementById("menu-grid");
  grid.replaceChildren();

  const q = state.search.trim().toLowerCase();
  const items = state.menu.filter(
    (item) =>
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
  );

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No dishes match your filter.";
    grid.append(empty);
    return;
  }

  const isAdmin = state.user?.role === "admin";

  for (const item of items) {
    const card = document.createElement("article");
    card.className = "menu-card";

    const top = document.createElement("div");

    const meta = document.createElement("div");
    meta.className = "card-meta";

    const cat = document.createElement("span");
    cat.className = "cat-tag";
    cat.textContent = item.category;

    const avail = document.createElement("span");
    avail.className = "avail-tag";
    avail.textContent = item.available ? "Available" : "Unavailable";

    meta.append(cat, avail);

    const title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = item.name;

    top.append(meta, title);

    const foot = document.createElement("div");
    foot.className = "card-foot";

    const price = document.createElement("span");
    price.className = "price";
    price.textContent = `₹${Number(item.price).toFixed(2).replace(/\.00$/, "")}`;

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn btn-primary btn-sm";
    addBtn.textContent = "Add";
    addBtn.disabled = !item.available;
    addBtn.addEventListener("click", () => addToCart(item));
    actions.append(addBtn);

    if (isAdmin) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-secondary btn-sm";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => openItemDialog(item));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-danger btn-sm";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => deleteMenuItem(item));

      actions.append(editBtn, delBtn);
    }

    foot.append(price, actions);
    card.append(top, foot);
    grid.append(card);
  }
}

/* ---------- Cart ---------- */
function addToCart(item) {
  const existing = state.cart.find((c) => c.item_id === item.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      item_id: item.id,
      name: item.name,
      price: item.price,
      quantity: 1,
    });
  }
  saveCart();
  showBanner(`Added ${item.name} to cart.`);
}

function renderCartBadge() {
  const count = state.cart.reduce((sum, c) => sum + c.quantity, 0);
  document.getElementById("cart-count").textContent = String(count);
}

function renderCartDialog() {
  const list = document.getElementById("cart-items");
  const totalEl = document.getElementById("cart-total");
  const placeBtn = document.getElementById("place-order-btn");
  list.replaceChildren();

  if (!state.cart.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Your cart is empty.";
    list.append(empty);
    totalEl.textContent = "₹0.00";
    placeBtn.disabled = true;
    return;
  }

  placeBtn.disabled = false;
  let total = 0;

  for (const line of state.cart) {
    total += line.price * line.quantity;

    const row = document.createElement("div");
    row.className = "cart-row";

    const info = document.createElement("div");
    info.className = "cart-row-info";

    const name = document.createElement("div");
    name.className = "cart-row-name";
    name.textContent = line.name;

    const sub = document.createElement("div");
    sub.className = "cart-row-price";
    sub.textContent = `₹${line.price} × ${line.quantity} = ₹${(
      line.price * line.quantity
    ).toFixed(2)}`;

    info.append(name, sub);

    const qty = document.createElement("div");
    qty.className = "qty-controls";

    const dec = document.createElement("button");
    dec.type = "button";
    dec.className = "btn btn-secondary btn-sm";
    dec.textContent = "−";
    dec.setAttribute("aria-label", `Decrease quantity of ${line.name}`);
    dec.addEventListener("click", () => {
      line.quantity -= 1;
      if (line.quantity <= 0) {
        state.cart = state.cart.filter((c) => c.item_id !== line.item_id);
      }
      saveCart();
      renderCartDialog();
    });

    const inc = document.createElement("button");
    inc.type = "button";
    inc.className = "btn btn-secondary btn-sm";
    inc.textContent = "+";
    inc.setAttribute("aria-label", `Increase quantity of ${line.name}`);
    inc.addEventListener("click", () => {
      line.quantity += 1;
      saveCart();
      renderCartDialog();
    });

    qty.append(dec, inc);
    row.append(info, qty);
    list.append(row);
  }

  totalEl.textContent = `₹${total.toFixed(2)}`;
}

async function placeOrder() {
  if (!state.cart.length) return;
  if (!state.user) {
    document.getElementById("cart-dialog").close();
    document.getElementById("auth-dialog").showModal();
    showBanner("Please sign in to place your order.");
    return;
  }

  try {
    const payload = {
      items: state.cart.map((c) => ({ item_id: c.item_id, quantity: c.quantity })),
    };
    const order = await apiFetch("/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.cart = [];
    saveCart();
    document.getElementById("cart-dialog").close();
    showBanner(`Order #${order.id} placed! Total: ₹${order.total.toFixed(2)}`);
    await renderOrders();
  } catch (err) {
    showBanner(`Order failed: ${err.message}`);
  }
}

/* ---------- Orders ---------- */
async function renderOrders() {
  const list = document.getElementById("orders-list");
  list.replaceChildren();

  if (!state.user) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Sign in to view your orders.";
    list.append(empty);
    return;
  }

  try {
    const orders = await apiFetch("/orders/me");
    if (!orders.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "You haven’t placed any orders yet.";
      list.append(empty);
      return;
    }

    const menuMap = new Map(state.menu.map((m) => [m.id, m.name]));

    for (const order of [...orders].reverse()) {
      const card = document.createElement("article");
      card.className = "order-card";

      const head = document.createElement("div");
      head.className = "order-head";

      const idEl = document.createElement("span");
      idEl.className = "order-id";
      idEl.textContent = `Order #${order.id}`;

      const status = document.createElement("span");
      status.className = `status-pill status-${order.status}`;
      status.textContent = order.status;

      head.append(idEl, status);

      const ul = document.createElement("ul");
      ul.className = "order-items";
      for (const line of order.items) {
        const li = document.createElement("li");
        const dishName = menuMap.get(line.item_id) || `Item #${line.item_id}`;
        li.textContent = `${dishName} × ${line.quantity}`;
        ul.append(li);
      }

      const foot = document.createElement("div");
      foot.className = "order-foot";

      const dateEl = document.createElement("span");
      dateEl.textContent = new Date(order.created_at).toLocaleString();

      const totalEl = document.createElement("strong");
      totalEl.textContent = `Total: ₹${Number(order.total).toFixed(2)}`;

      foot.append(dateEl, totalEl);
      card.append(head, ul, foot);
      list.append(card);
    }
  } catch (err) {
    const errEl = document.createElement("p");
    errEl.className = "empty-state";
    errEl.textContent = err.message;
    list.append(errEl);
  }
}

/* ---------- Admin Menu CRUD ---------- */
function openItemDialog(item = null) {
  const dialog = document.getElementById("item-dialog");
  document.getElementById("item-dialog-title").textContent = item
    ? "Edit Menu Item"
    : "Add Menu Item";
  document.getElementById("item-id").value = item ? String(item.id) : "";
  document.getElementById("item-name").value = item ? item.name : "";
  document.getElementById("item-category").value = item ? item.category : "";
  document.getElementById("item-price").value = item ? String(item.price) : "";
  document.getElementById("item-available").checked = item ? item.available : true;
  document.getElementById("item-error").hidden = true;
  dialog.showModal();
}

async function deleteMenuItem(item) {
  if (!confirm(`Delete "${item.name}" from the menu?`)) return;
  try {
    await apiFetch(`/menu/${item.id}`, { method: "DELETE" });
    showBanner(`Deleted ${item.name}.`);
    await loadMenu();
  } catch (err) {
    showBanner(`Delete failed: ${err.message}`);
  }
}

/* ---------- Event Wiring ---------- */
function wireEvents() {
  document.getElementById("menu-search").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderMenu();
  });

  document.getElementById("available-only").addEventListener("change", (e) => {
    state.availableOnly = e.target.checked;
    loadMenu();
  });

  document.getElementById("refresh-orders-btn").addEventListener("click", renderOrders);

  document.getElementById("cart-open-btn").addEventListener("click", () => {
    renderCartDialog();
    document.getElementById("cart-dialog").showModal();
  });
  document.getElementById("cart-close-btn").addEventListener("click", () => {
    document.getElementById("cart-dialog").close();
  });
  document.getElementById("clear-cart-btn").addEventListener("click", () => {
    state.cart = [];
    saveCart();
    renderCartDialog();
  });
  document.getElementById("place-order-btn").addEventListener("click", placeOrder);

  // Auth modal tabs & forms
  const authDialog = document.getElementById("auth-dialog");
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");

  document.getElementById("auth-close-btn").addEventListener("click", () => authDialog.close());

  tabLogin.addEventListener("click", () => {
    tabLogin.classList.add("is-active");
    tabLogin.setAttribute("aria-selected", "true");
    tabRegister.classList.remove("is-active");
    tabRegister.setAttribute("aria-selected", "false");
    loginForm.hidden = false;
    registerForm.hidden = true;
  });

  tabRegister.addEventListener("click", () => {
    tabRegister.classList.add("is-active");
    tabRegister.setAttribute("aria-selected", "true");
    tabLogin.classList.remove("is-active");
    tabLogin.setAttribute("aria-selected", "false");
    registerForm.hidden = false;
    loginForm.hidden = true;
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    errEl.hidden = true;
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    try {
      const body = new URLSearchParams({ username: email, password });
      const data = await apiFetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      state.token = data.access_token;
      localStorage.setItem("instafood_token", state.token);
      authDialog.close();
      loginForm.reset();
      await loadCurrentUser();
      renderMenu();
      await renderOrders();
      showBanner(`Welcome back, ${state.user.name}!`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("register-error");
    errEl.hidden = true;
    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;

    try {
      await apiFetch("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const body = new URLSearchParams({ username: email, password });
      const data = await apiFetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      state.token = data.access_token;
      localStorage.setItem("instafood_token", state.token);
      authDialog.close();
      registerForm.reset();
      await loadCurrentUser();
      renderMenu();
      await renderOrders();
      showBanner(`Account created! Welcome, ${state.user.name}.`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  // Admin menu item modal
  document.getElementById("admin-add-item-btn").addEventListener("click", () => openItemDialog());
  document.getElementById("item-close-btn").addEventListener("click", () => {
    document.getElementById("item-dialog").close();
  });

  document.getElementById("item-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("item-error");
    errEl.hidden = true;

    const id = document.getElementById("item-id").value;
    const payload = {
      name: document.getElementById("item-name").value.trim(),
      category: document.getElementById("item-category").value.trim(),
      price: Number(document.getElementById("item-price").value),
      available: document.getElementById("item-available").checked,
    };

    try {
      if (id) {
        await apiFetch(`/menu/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        showBanner(`Updated ${payload.name}.`);
      } else {
        await apiFetch("/menu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        showBanner(`Added ${payload.name} to menu.`);
      }
      document.getElementById("item-dialog").close();
      await loadMenu();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  // Admin order status form
  document.getElementById("admin-status-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("admin-order-id").value;
    const status = document.getElementById("admin-order-status").value;
    if (!id) return;
    try {
      await apiFetch(`/orders/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      showBanner(`Order #${id} updated to "${status}".`);
      await renderOrders();
    } catch (err) {
      showBanner(`Status update failed: ${err.message}`);
    }
  });
}

/* ---------- Boot ---------- */
async function init() {
  initThemeToggle();
  initDialogFallbacks();
  renderCartBadge();
  wireEvents();
  await loadCurrentUser();
  await loadMenu();
  await renderOrders();
}

init();
