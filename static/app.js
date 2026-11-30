let currentUser = null;
let authMode = "login";
let authRole = "buyer";
let cart = [];
let categories = [];

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = isError ? "toast error" : "toast";
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3200);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }
  return data;
}

async function init() {
  await loadCategories();
  await refreshMe();
  renderLandingAuthFields();
  if (currentUser) {
    if (currentUser.role === "farmer") switchView("farmer-dash");
    else if (currentUser.role === "admin") switchView("admin-reports");
    else switchView("marketplace");
  } else {
    switchView("landing");
  }
}

async function loadCategories() {
  const data = await api("/api/categories");
  categories = data.categories;
  const catFilter = document.getElementById("categoryFilter");
  const prodCat = document.getElementById("prodCategory");
  categories.forEach((c) => {
    catFilter.insertAdjacentHTML("beforeend", `<option value="${c.category_name}">${c.category_name}</option>`);
    prodCat.insertAdjacentHTML("beforeend", `<option value="${c.category_id}">${c.category_name}</option>`);
  });
}

async function refreshMe() {
  const data = await api("/api/me");
  currentUser = data.user;
  renderAuthUI();
}

function renderAuthUI() {
  const authArea = document.getElementById("authArea");
  const navLinks = document.getElementById("navLinks");
  const navBuyer = document.getElementById("navBuyerOrders");
  const navFarmer = document.getElementById("navFarmerDash");
  const navAdmin = document.getElementById("navAdminReports");
  const cartBtn = document.getElementById("cartBtn");

  navBuyer.classList.add("hidden");
  navFarmer.classList.add("hidden");
  navAdmin.classList.add("hidden");
  cartBtn.classList.add("hidden");

  if (!currentUser) {
    navLinks.classList.add("hidden");
    authArea.innerHTML = "";
    return;
  }

  navLinks.classList.remove("hidden");
  authArea.innerHTML = `
    <div class="user-pill">
      <span class="role-tag">${currentUser.role}</span>
      <span>${currentUser.name}</span>
      <button class="btn btn-outline btn-sm" onclick="logout()">Sign Out</button>
    </div>
  `;

  if (currentUser.role === "buyer") {
    navBuyer.classList.remove("hidden");
    cartBtn.classList.remove("hidden");
  } else if (currentUser.role === "farmer") {
    navFarmer.classList.remove("hidden");
  } else if (currentUser.role === "admin") {
    navAdmin.classList.remove("hidden");
  }
}

function switchView(view) {
  document.querySelectorAll(".view-section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(`view-${view}`).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });

  if (view === "marketplace") loadMarketplace();
  if (view === "buyer-orders") loadBuyerOrders();
  if (view === "farmer-dash") loadFarmerDashboard();
  if (view === "admin-reports") loadAdminReports();
}

// MARKETPLACE
async function loadMarketplace() {
  const q = document.getElementById("searchInput").value.trim();
  const category = document.getElementById("categoryFilter").value;
  const district = document.getElementById("districtFilter").value;
  const organic = document.getElementById("organicFilter").checked ? "1" : "";
  const sort = document.getElementById("sortFilter") ? document.getElementById("sortFilter").value : "price_asc";

  const params = new URLSearchParams({ q, category, district, organic, sort });
  const data = await api(`/api/marketplace?${params.toString()}`);

  if (data.stats) {
    document.getElementById("marketplaceStats").innerHTML = `
      <div class="hero-stat"><span class="hero-stat-val mono">${data.stats.farmers}</span><span class="hero-stat-lbl">Active Farms</span></div>
      <div class="hero-stat"><span class="hero-stat-val mono">${data.stats.listings}</span><span class="hero-stat-lbl">In-Stock Listings</span></div>
      <div class="hero-stat"><span class="hero-stat-val mono">${data.stats.organic}</span><span class="hero-stat-lbl">Organic Items</span></div>
      <div class="hero-stat"><span class="hero-stat-val mono">${data.stats.orders}</span><span class="hero-stat-lbl">Orders Placed</span></div>
    `;
  }

  const distSel = document.getElementById("districtFilter");
  const currentDist = distSel.value;
  distSel.innerHTML = `<option value="">All Districts</option>`;
  data.districts.forEach((d) => {
    distSel.insertAdjacentHTML("beforeend", `<option value="${d}" ${d === currentDist ? "selected" : ""}>${d}</option>`);
  });

  const grid = document.getElementById("marketplaceGrid");
  if (!data.items.length) {
    grid.innerHTML = `<p class="muted">No matching in-stock produce found.</p>`;
    return;
  }

function getProduceImage(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("tomato")) return "/static/images/tomato.svg";
  if (n.includes("potato")) return "/static/images/potato.svg";
  if (n.includes("mango")) return "/static/images/mango.svg";
  if (n.includes("rice")) return "/static/images/rice.svg";
  if (n.includes("brinjal")) return "/static/images/brinjal.svg";
  if (n.includes("banana")) return "/static/images/banana.svg";
  if (n.includes("milk")) return "/static/images/milk.svg";
  if (n.includes("pea")) return "/static/images/peas.svg";
  return "/static/images/default.svg";
}

  grid.innerHTML = data.items
    .map(
      (item) => `
    <div class="produce-card">
      <div>
        <img class="produce-img" src="${getProduceImage(item.produce)}" alt="${item.produce}" />
        <div class="produce-top">
          <div>
            <div class="produce-name">${item.produce}</div>
            <div class="produce-cat">${item.category}</div>
          </div>
          ${item.is_organic ? `<span class="badge badge-organic">Organic</span>` : ""}
        </div>
        <div class="produce-meta" style="margin-top: 10px;">
          <span>Farmer: <strong>${item.farmer}</strong></span>
          <span>Location: ${item.village}, ${item.district}</span>
          <span>Harvested: ${item.harvest_date || "—"}</span>
          <span>Rating: ${item.reviews > 0 ? `${item.avg_rating} / 5 (${item.reviews})` : "No reviews yet"}
            <button class="btn btn-outline btn-sm" style="margin-left:6px; padding:2px 7px;" onclick='openProductDetailModal(${JSON.stringify(item)})'>Details</button>
          </span>
        </div>
      </div>

      <div>
        <div class="produce-price-row">
          <div class="price mono">₹${Number(item.price_per_unit).toFixed(2)} <span class="muted" style="font-size:0.8rem;">/ ${item.unit}</span></div>
          <div class="muted mono" style="font-size:0.8rem;">${item.quantity_available} ${item.unit} left</div>
        </div>
        <div class="produce-actions" style="margin-top: 10px;">
          <input type="number" min="1" max="${item.quantity_available}" value="1" id="qty-${item.product_id}" class="input qty-input" />
          <button class="btn btn-primary btn-full" onclick='addToCart(${JSON.stringify(item)})'>Add to Order</button>
        </div>
      </div>
    </div>
  `
    )
    .join("");
}

// CART & CHECKOUT
function addToCart(item) {
  if (!currentUser || currentUser.role !== "buyer") {
    openAuthModal();
    setAuthRole("buyer");
    showToast("Please sign in as a Buyer to place an order.", true);
    return;
  }
  const qtyInput = document.getElementById(`qty-${item.product_id}`);
  const qty = parseInt(qtyInput.value, 10) || 1;
  if (qty <= 0 || qty > item.quantity_available) {
    showToast("Invalid quantity.", true);
    return;
  }

  const existing = cart.find((c) => c.product_id === item.product_id);
  if (existing) {
    existing.quantity = Math.min(item.quantity_available, existing.quantity + qty);
  } else {
    cart.push({
      product_id: item.product_id,
      produce: item.produce,
      unit: item.unit,
      price_per_unit: item.price_per_unit,
      quantity: qty,
    });
  }
  renderCart();
  showToast(`Added ${qty} ${item.unit} of ${item.produce}`);
}

function renderCart() {
  document.getElementById("cartCount").textContent = cart.length;
  const container = document.getElementById("cartItems");
  if (!cart.length) {
    container.innerHTML = `<p class="muted">Your order cart is empty.</p>`;
    document.getElementById("cartTotal").textContent = "₹0.00";
    return;
  }

  let total = 0;
  container.innerHTML = cart
    .map((c, idx) => {
      const sub = c.quantity * c.price_per_unit;
      total += sub;
      return `
      <div class="order-item-row" style="padding: 8px 0; border-bottom: 1px solid var(--border);">
        <div>
          <div><strong>${c.produce}</strong></div>
          <div class="muted mono" style="font-size:0.8rem;">${c.quantity} ${c.unit} × ₹${c.price_per_unit.toFixed(2)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="mono">₹${sub.toFixed(2)}</span>
          <button class="icon-btn" onclick="removeCartItem(${idx})">&times;</button>
        </div>
      </div>
    `;
    })
    .join("");
  document.getElementById("cartTotal").textContent = `₹${total.toFixed(2)}`;
}

function removeCartItem(idx) {
  cart.splice(idx, 1);
  renderCart();
}

function toggleCart(open) {
  document.getElementById("cartDrawer").classList.toggle("hidden", !open);
  if (open) renderCart();
}

async function placeOrder() {
  if (!cart.length) return showToast("Cart is empty.", true);
  const method = document.getElementById("checkoutMethod").value;
  try {
    const res = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        items: cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity })),
        method,
      }),
    });
    cart = [];
    renderCart();
    toggleCart(false);
    showToast(`Order #${res.order_id} placed (₹${res.total_amount.toFixed(2)}).`);
    loadMarketplace();
  } catch (e) {
    showToast(e.message, true);
  }
}

// BUYER ORDERS
async function loadBuyerOrders() {
  const data = await api("/api/buyer/orders");
  const list = document.getElementById("buyerOrdersList");
  if (!data.orders.length) {
    list.innerHTML = `<p class="muted">You have not placed any orders yet.</p>`;
    return;
  }

  list.innerHTML = data.orders
    .map(
      (o) => `
    <div class="order-card">
      <div class="order-head">
        <div>
          <strong class="mono">Order #${o.order_id}</strong>
          <span class="muted" style="margin-left: 8px;">${o.order_date}</span>
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <span class="badge badge-organic">${o.order_status}</span>
          <span class="badge ${o.payment_status === "Paid" ? "badge-organic" : "badge-pending"}">
            Payment: ${o.payment_status} (${o.method})
          </span>
          <strong class="mono">₹${Number(o.total_amount).toFixed(2)}</strong>
          ${
            o.payment_status === "Pending"
              ? `<button class="btn btn-primary btn-sm" onclick="payOrder(${o.order_id}, '${o.method}')">Pay Now</button>`
              : ""
          }
        </div>
      </div>
      <div class="order-items-list">
        ${o.items
          .map(
            (it) => `
          <div class="order-item-row">
            <span>${it.produce} (${it.quantity} ${it.unit} × ₹${Number(it.unit_price).toFixed(2)}) — <em>${it.farmer}</em></span>
            <button class="btn btn-outline btn-sm" onclick="openReviewModal(${it.product_id}, '${it.produce}')">Rate Product</button>
          </div>
        `
          )
          .join("")}
      </div>
    </div>
  `
    )
    .join("");
}

async function payOrder(orderId, method) {
  try {
    await api(`/api/buyer/payments/${orderId}/pay`, {
      method: "POST",
      body: JSON.stringify({ method }),
    });
    showToast(`Payment confirmed for Order #${orderId}`);
    loadBuyerOrders();
  } catch (e) {
    showToast(e.message, true);
  }
}

function openReviewModal(productId, produceName) {
  document.getElementById("reviewProductId").value = productId;
  document.getElementById("reviewModalTitle").textContent = `Rate ${produceName}`;
  document.getElementById("reviewComment").value = "";
  document.getElementById("reviewModal").classList.remove("hidden");
}

function closeReviewModal() {
  document.getElementById("reviewModal").classList.add("hidden");
}

async function submitReview(e) {
  e.preventDefault();
  try {
    await api("/api/buyer/reviews", {
      method: "POST",
      body: JSON.stringify({
        product_id: parseInt(document.getElementById("reviewProductId").value, 10),
        rating: parseInt(document.getElementById("reviewRating").value, 10),
        comment: document.getElementById("reviewComment").value,
      }),
    });
    closeReviewModal();
    showToast("Review submitted.");
  } catch (e) {
    showToast(e.message, true);
  }
}

// FARMER DASHBOARD
async function loadFarmerDashboard() {
  const data = await api("/api/farmer/dashboard");
  const earn = data.earnings || { total_earned: 0, orders_fulfilled: 0 };

  document.getElementById("farmerStats").innerHTML = `
    <div class="stat-card">
      <div class="stat-label">Total Earned (vw_farmer_earnings)</div>
      <div class="stat-value mono">₹${Number(earn.total_earned).toFixed(2)}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Orders Fulfilled</div>
      <div class="stat-value mono">${earn.orders_fulfilled}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Active Listings</div>
      <div class="stat-value mono">${data.products.length}</div>
    </div>
  `;

  document.getElementById("farmerProductsBody").innerHTML = data.products
    .map(
      (p) => `
    <tr>
      <td class="mono">#${p.product_id}</td>
      <td><strong>${p.name}</strong></td>
      <td>${p.category}</td>
      <td class="mono">₹${Number(p.price_per_unit).toFixed(2)} / ${p.unit}</td>
      <td class="mono">${p.quantity_available} ${p.unit}</td>
      <td>${p.harvest_date || "—"}</td>
      <td>${p.is_organic ? "Yes" : "No"}</td>
      <td style="display:flex; gap:6px;">
        <button class="btn btn-outline btn-sm" onclick='openEditProductModal(${JSON.stringify(p)})'>Edit</button>
        <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.product_id})">Delete</button>
      </td>
    </tr>
  `
    )
    .join("");

  document.getElementById("farmerOrdersBody").innerHTML = data.order_items.length
    ? data.order_items
        .map(
          (oi) => `
      <tr>
        <td class="mono">#${oi.order_id}</td>
        <td>${oi.buyer_name} (${oi.buyer_type})</td>
        <td>${oi.produce}</td>
        <td class="mono">${oi.quantity} ${oi.unit}</td>
        <td class="mono">₹${Number(oi.unit_price).toFixed(2)}</td>
        <td class="mono">₹${Number(oi.line_total).toFixed(2)}</td>
        <td><span class="badge badge-organic">${oi.order_status}</span></td>
      </tr>
    `
        )
        .join("")
    : `<tr><td colspan="7" class="muted">No orders received yet.</td></tr>`;
}

function openAddProductModal() {
  document.getElementById("productModal").classList.remove("hidden");
}

function closeProductModal() {
  document.getElementById("productModal").classList.add("hidden");
}

async function submitProduct(e) {
  e.preventDefault();
  try {
    await api("/api/farmer/products", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("prodName").value,
        category_id: parseInt(document.getElementById("prodCategory").value, 10),
        unit: document.getElementById("prodUnit").value,
        price_per_unit: parseFloat(document.getElementById("prodPrice").value),
        quantity_available: parseInt(document.getElementById("prodQty").value, 10),
        harvest_date: document.getElementById("prodDate").value,
        is_organic: document.getElementById("prodOrganic").checked,
      }),
    });
    closeProductModal();
    showToast("Produce listed.");
    loadFarmerDashboard();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteProduct(id) {
  try {
    await api(`/api/farmer/products/${id}`, { method: "DELETE" });
    showToast("Listing deleted.");
    loadFarmerDashboard();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ADMIN REPORTS
async function loadAdminReports() {
  const data = await api("/api/admin/reports");

  document.getElementById("repEarningsBody").innerHTML = data.vw_farmer_earnings
    .map(
      (r) => `
    <tr>
      <td><strong>${r.farmer}</strong></td>
      <td>${r.village}</td>
      <td>${r.district}</td>
      <td class="mono">${r.orders_fulfilled}</td>
      <td class="mono">₹${Number(r.total_earned).toFixed(2)}</td>
    </tr>
  `
    )
    .join("");

  document.getElementById("repRatingsBody").innerHTML = data.vw_product_ratings
    .map(
      (r) => `
    <tr>
      <td><strong>${r.produce}</strong></td>
      <td class="mono">${r.avg_rating ?? "—"}</td>
      <td class="mono">${r.reviews}</td>
    </tr>
  `
    )
    .join("");

  document.getElementById("repDistrictBody").innerHTML = data.district_organic
    .map(
      (d) => `
    <tr>
      <td><strong>${d.district}</strong></td>
      <td class="mono">${d.organic_listings}</td>
      <td class="mono">${d.total_stock}</td>
    </tr>
  `
    )
    .join("");

  document.getElementById("repOrdersBody").innerHTML = data.orders
    .map(
      (o) => `
    <tr>
      <td class="mono">#${o.order_id}</td>
      <td>${o.buyer_name}</td>
      <td class="mono">₹${Number(o.total_amount).toFixed(2)}</td>
      <td>${o.method || "—"}</td>
      <td>
        <select class="input" style="padding:4px 8px; width:auto;" onchange="adminUpdateOrder(${o.order_id}, 'payment_status', this.value)">
          ${["Paid", "Pending", "Failed"].map((s) => `<option value="${s}" ${o.payment_status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </td>
      <td>
        <select class="input" style="padding:4px 8px; width:auto;" onchange="adminUpdateOrder(${o.order_id}, 'order_status', this.value)">
          ${["Placed", "Confirmed", "Delivered", "Cancelled"].map((s) => `<option value="${s}" ${o.order_status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </td>
    </tr>
  `
    )
    .join("");
}

// AUTH MODAL
function openAuthModal() {
  document.getElementById("authModal").classList.remove("hidden");
  renderAuthFields();
}

function closeAuthModal() {
  document.getElementById("authModal").classList.add("hidden");
}

function setAuthMode(mode) {
  authMode = mode;
  document.getElementById("tabLogin").classList.toggle("active", mode === "login");
  document.getElementById("tabRegister").classList.toggle("active", mode === "register");
  document.getElementById("authSubmitBtn").textContent = mode === "login" ? "Sign In" : "Create Account";
  renderAuthFields();
}

function setAuthRole(role) {
  authRole = role;
  document.querySelectorAll(".pill").forEach((p) => p.classList.toggle("active", p.dataset.role === role));
  renderAuthFields();
}

function renderAuthFields() {
  const box = document.getElementById("authFields");
  if (authRole === "admin") {
    box.innerHTML = `
      <div>
        <label class="field-label">Admin Passcode</label>
        <input type="password" id="authPasscode" class="input" required placeholder="admin123" />
      </div>
    `;
    return;
  }

  if (authMode === "login") {
    box.innerHTML = `
      <div>
        <label class="field-label">Registered Phone Number</label>
        <input type="text" id="authPhone" class="input" required placeholder="e.g. 9000000001" />
      </div>
    `;
    return;
  }

  if (authRole === "farmer") {
    box.innerHTML = `
      <div class="stack-sm">
        <div><label class="field-label">Full Name</label><input type="text" id="regName" class="input" required /></div>
        <div><label class="field-label">Phone (UNIQUE)</label><input type="text" id="regPhone" class="input" required /></div>
        <div><label class="field-label">Email (UNIQUE)</label><input type="email" id="regEmail" class="input" /></div>
        <div class="grid-2">
          <div><label class="field-label">Village</label><input type="text" id="regVillage" class="input" required /></div>
          <div><label class="field-label">District</label><input type="text" id="regDistrict" class="input" required /></div>
        </div>
        <div><label class="field-label">Farm Size (Acres > 0)</label><input type="number" step="0.01" min="0.01" id="regFarmSize" class="input" required /></div>
      </div>
    `;
  } else {
    box.innerHTML = `
      <div class="stack-sm">
        <div><label class="field-label">Full Name / Business</label><input type="text" id="regName" class="input" required /></div>
        <div><label class="field-label">Phone (UNIQUE)</label><input type="text" id="regPhone" class="input" required /></div>
        <div><label class="field-label">Email (UNIQUE)</label><input type="email" id="regEmail" class="input" /></div>
        <div><label class="field-label">Address</label><input type="text" id="regAddress" class="input" required /></div>
        <div>
          <label class="field-label">Buyer Type</label>
          <select id="regBuyerType" class="input">
            <option value="Individual">Individual</option>
            <option value="Restaurant">Restaurant</option>
            <option value="Retailer">Retailer</option>
          </select>
        </div>
      </div>
    `;
  }
}

async function submitAuth(e) {
  e.preventDefault();
  try {
    if (authMode === "login" || authRole === "admin") {
      const payload = { role: authRole };
      if (authRole === "admin") payload.passcode = document.getElementById("authPasscode").value;
      else payload.phone = document.getElementById("authPhone").value;
      await api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
    } else {
      const payload = {
        role: authRole,
        name: document.getElementById("regName").value,
        phone: document.getElementById("regPhone").value,
        email: document.getElementById("regEmail").value,
      };
      if (authRole === "farmer") {
        payload.village = document.getElementById("regVillage").value;
        payload.district = document.getElementById("regDistrict").value;
        payload.farm_size_acres = parseFloat(document.getElementById("regFarmSize").value);
      } else {
        payload.address = document.getElementById("regAddress").value;
        payload.buyer_type = document.getElementById("regBuyerType").value;
      }
      await api("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
    }
    closeAuthModal();
    await refreshMe();
    showToast(`Signed in as ${currentUser.name}`);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function quickLogin(role, credential) {
  try {
    const payload = role === "admin" ? { role, passcode: credential } : { role, phone: credential };
    await api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
    closeAuthModal();
    await refreshMe();
    showToast(`Signed in as ${currentUser.name}`);
    if (role === "farmer") switchView("farmer-dash");
    else if (role === "admin") switchView("admin-reports");
    else switchView("marketplace");
  } catch (err) {
    showToast(err.message, true);
  }
}

async function logout() {
  await api("/api/auth/logout", { method: "POST" });
  currentUser = null;
  cart = [];
  renderAuthUI();
  switchView("landing");
  showToast("Signed out.");
}

// LANDING INLINE AUTH
let landAuthMode = "login";
let landAuthRole = "buyer";

function setLandingAuthMode(mode) {
  landAuthMode = mode;
  document.getElementById("landTabLogin").classList.toggle("active", mode === "login");
  document.getElementById("landTabRegister").classList.toggle("active", mode === "register");
  document.getElementById("landAuthSubmitBtn").textContent = mode === "login" ? "Sign In" : "Create Account";
  renderLandingAuthFields();
}

function setLandingAuthRole(role) {
  landAuthRole = role;
  document.querySelectorAll("[data-land-role]").forEach((p) => p.classList.toggle("active", p.dataset.landRole === role));
  renderLandingAuthFields();
}

function renderLandingAuthFields() {
  const box = document.getElementById("landAuthFields");
  if (!box) return;
  if (landAuthRole === "admin") {
    box.innerHTML = `
      <div>
        <label class="field-label">Admin Passcode</label>
        <input type="password" id="landAuthPasscode" class="input" required placeholder="admin123" />
      </div>
    `;
    return;
  }
  if (landAuthMode === "login") {
    box.innerHTML = `
      <div>
        <label class="field-label">Registered Phone Number</label>
        <input type="text" id="landAuthPhone" class="input" required placeholder="e.g. 9000000001" />
      </div>
    `;
    return;
  }
  if (landAuthRole === "farmer") {
    box.innerHTML = `
      <div class="stack-sm">
        <div><label class="field-label">Full Name</label><input type="text" id="landRegName" class="input" required /></div>
        <div><label class="field-label">Phone (UNIQUE)</label><input type="text" id="landRegPhone" class="input" required /></div>
        <div><label class="field-label">Email (UNIQUE)</label><input type="email" id="landRegEmail" class="input" /></div>
        <div class="grid-2">
          <div><label class="field-label">Village</label><input type="text" id="landRegVillage" class="input" required /></div>
          <div><label class="field-label">District</label><input type="text" id="landRegDistrict" class="input" required /></div>
        </div>
        <div><label class="field-label">Farm Size (Acres > 0)</label><input type="number" step="0.01" min="0.01" id="landRegFarmSize" class="input" required /></div>
      </div>
    `;
  } else {
    box.innerHTML = `
      <div class="stack-sm">
        <div><label class="field-label">Full Name / Business</label><input type="text" id="landRegName" class="input" required /></div>
        <div><label class="field-label">Phone (UNIQUE)</label><input type="text" id="landRegPhone" class="input" required /></div>
        <div><label class="field-label">Email (UNIQUE)</label><input type="email" id="landRegEmail" class="input" /></div>
        <div><label class="field-label">Address</label><input type="text" id="landRegAddress" class="input" required /></div>
        <div>
          <label class="field-label">Buyer Type</label>
          <select id="landRegBuyerType" class="input">
            <option value="Individual">Individual</option>
            <option value="Restaurant">Restaurant</option>
            <option value="Retailer">Retailer</option>
          </select>
        </div>
      </div>
    `;
  }
}

async function submitLandingAuth(e) {
  e.preventDefault();
  try {
    if (landAuthMode === "login" || landAuthRole === "admin") {
      const payload = { role: landAuthRole };
      if (landAuthRole === "admin") payload.passcode = document.getElementById("landAuthPasscode").value;
      else payload.phone = document.getElementById("landAuthPhone").value;
      await api("/api/auth/login", { method: "POST", body: JSON.stringify(payload) });
    } else {
      const payload = {
        role: landAuthRole,
        name: document.getElementById("landRegName").value,
        phone: document.getElementById("landRegPhone").value,
        email: document.getElementById("landRegEmail").value,
      };
      if (landAuthRole === "farmer") {
        payload.village = document.getElementById("landRegVillage").value;
        payload.district = document.getElementById("landRegDistrict").value;
        payload.farm_size_acres = parseFloat(document.getElementById("landRegFarmSize").value);
      } else {
        payload.address = document.getElementById("landRegAddress").value;
        payload.buyer_type = document.getElementById("landRegBuyerType").value;
      }
      await api("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
    }
    await refreshMe();
    showToast(`Signed in as ${currentUser.name}`);
    if (currentUser.role === "farmer") switchView("farmer-dash");
    else if (currentUser.role === "admin") switchView("admin-reports");
    else switchView("marketplace");
  } catch (err) {
    showToast(err.message, true);
  }
}

async function openProductDetailModal(item) {
  document.getElementById("detailTitle").textContent = `${item.produce} (${item.category})`;
  const body = document.getElementById("detailBody");
  body.innerHTML = `<p class="muted">Loading reviews...</p>`;
  document.getElementById("productDetailModal").classList.remove("hidden");

  const data = await api(`/api/products/${item.product_id}/reviews`);
  const reviewsHtml = data.reviews.length
    ? data.reviews
        .map(
          (r) => `
      <div class="review-item">
        <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
          <strong>${r.buyer_name} (${r.buyer_type})</strong>
          <span class="mono">${r.rating}/5 ★</span>
        </div>
        <div style="font-size:0.875rem;">${r.comment || "No comment."}</div>
      </div>
    `
        )
        .join("")
    : `<p class="muted">No buyer reviews yet.</p>`;

  body.innerHTML = `
    <div style="font-size:0.875rem; display:grid; gap:4px; padding-bottom:10px; border-bottom:1px solid var(--border);">
      <div><strong>Farmer:</strong> ${item.farmer}</div>
      <div><strong>Location:</strong> ${item.village}, ${item.district}, ${item.state || "Odisha"}</div>
      <div><strong>Harvest Date:</strong> ${item.harvest_date || "—"}</div>
      <div><strong>Price:</strong> <span class="mono">₹${Number(item.price_per_unit).toFixed(2)} / ${item.unit}</span></div>
    </div>
    <div style="font-weight:600; font-size:0.9rem; margin-top:4px;">Buyer Reviews</div>
    ${reviewsHtml}
  `;
}

function closeProductDetailModal() {
  document.getElementById("productDetailModal").classList.add("hidden");
}

function openEditProductModal(p) {
  document.getElementById("editProdId").value = p.product_id;
  document.getElementById("editProdTitle").textContent = `Edit ${p.name}`;
  document.getElementById("editProdPrice").value = p.price_per_unit;
  document.getElementById("editProdQty").value = p.quantity_available;
  document.getElementById("editProdOrganic").checked = !!p.is_organic;
  document.getElementById("editProductModal").classList.remove("hidden");
}

function closeEditProductModal() {
  document.getElementById("editProductModal").classList.add("hidden");
}

async function submitEditProduct(e) {
  e.preventDefault();
  const id = document.getElementById("editProdId").value;
  try {
    await api(`/api/farmer/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        price_per_unit: parseFloat(document.getElementById("editProdPrice").value),
        quantity_available: parseInt(document.getElementById("editProdQty").value, 10),
        is_organic: document.getElementById("editProdOrganic").checked ? 1 : 0,
      }),
    });
    closeEditProductModal();
    showToast("Listing updated.");
    loadFarmerDashboard();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function adminUpdateOrder(orderId, field, value) {
  try {
    await api(`/api/admin/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ [field]: value }),
    });
    showToast(`Order #${orderId} updated.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

function initMeadowCanvas() {
  const canvas = document.getElementById("meadowCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const hills = [
    { color: "#b7c2ab", base: 0.62, amp: 22, freq: 0.0035, phase: 0.4 },
    { color: "#a3b384", base: 0.68, amp: 26, freq: 0.0042, phase: 1.5 },
    { color: "#93a964", base: 0.74, amp: 24, freq: 0.0038, phase: 2.7 },
    { color: "#829a52", base: 0.80, amp: 22, freq: 0.0048, phase: 0.9 },
    { color: "#6c8240", base: 0.86, amp: 18, freq: 0.0052, phase: 3.8 },
    { color: "#253019", base: 0.92, amp: 14, freq: 0.0040, phase: 5.1 },
  ];

  let px = 0;
  function draw() {
    const w = canvas.width = canvas.offsetWidth * (window.devicePixelRatio || 1);
    const h = canvas.height = canvas.offsetHeight * (window.devicePixelRatio || 1);
    ctx.clearRect(0, 0, w, h);

    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.75);
    sky.addColorStop(0, "#f4f4ef");
    sky.addColorStop(1, "#e9ece3");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    hills.forEach((hill, idx) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      const yBase = h * hill.base;
      const shift = px * (idx + 1) * 6;
      for (let x = 0; x <= w; x += 6) {
        const y = yBase - Math.sin((x + shift) * hill.freq + hill.phase) * hill.amp - Math.cos((x + shift) * hill.freq * 0.5) * (hill.amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = hill.color;
      ctx.fill();
    });
  }

  window.addEventListener("resize", draw);
  canvas.parentElement.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    px = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
    requestAnimationFrame(draw);
  });
  draw();
}

init();
initMeadowCanvas();
