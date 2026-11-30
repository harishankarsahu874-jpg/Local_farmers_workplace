from flask import Flask, render_template, request, jsonify, session
import sqlite3
from db import get_db, init_db

app = Flask(__name__)
app.secret_key = "farmers-marketplace-dbms-secret-key"

init_db()


def row_to_dict(row):
    return dict(row) if row else None


def rows_to_list(rows):
    return [dict(r) for r in rows]


@app.after_request
def add_no_cache(response):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return response


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/me")
def me():
    return jsonify({"user": session.get("user")})


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    role = data.get("role")
    phone = (data.get("phone") or "").strip()

    if role == "admin":
        passcode = (data.get("passcode") or "").strip()
        if passcode != "admin123":
            return jsonify({"error": "Invalid admin passcode (use admin123)."}), 401
        user = {"role": "admin", "id": 0, "name": "System Admin"}
        session["user"] = user
        return jsonify({"user": user})

    if not phone:
        return jsonify({"error": "Phone number is required."}), 400

    conn = get_db()
    try:
        if role == "farmer":
            row = conn.execute(
                "SELECT farmer_id, name, phone, village, district, state, farm_size_acres FROM Farmer WHERE phone = ?",
                (phone,),
            ).fetchone()
            if not row:
                return jsonify({"error": "No farmer found with this phone number."}), 404
            user = {
                "role": "farmer",
                "id": row["farmer_id"],
                "name": row["name"],
                "phone": row["phone"],
                "village": row["village"],
                "district": row["district"],
            }
            session["user"] = user
            return jsonify({"user": user})

        elif role == "buyer":
            row = conn.execute(
                "SELECT buyer_id, name, phone, address, buyer_type FROM Buyer WHERE phone = ?",
                (phone,),
            ).fetchone()
            if not row:
                return jsonify({"error": "No buyer found with this phone number."}), 404
            user = {
                "role": "buyer",
                "id": row["buyer_id"],
                "name": row["name"],
                "phone": row["phone"],
                "buyer_type": row["buyer_type"],
            }
            session["user"] = user
            return jsonify({"user": user})
        else:
            return jsonify({"error": "Invalid role."}), 400
    finally:
        conn.close()


@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    role = data.get("role")
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    email = (data.get("email") or "").strip() or None

    if not name or not phone:
        return jsonify({"error": "Name and phone number are required."}), 400

    conn = get_db()
    try:
        if role == "farmer":
            village = (data.get("village") or "").strip()
            district = (data.get("district") or "").strip()
            state = (data.get("state") or "Odisha").strip()
            farm_size = data.get("farm_size_acres")
            cur = conn.execute(
                """INSERT INTO Farmer (name, phone, email, village, district, state, farm_size_acres)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (name, phone, email, village, district, state, farm_size),
            )
            conn.commit()
            user = {
                "role": "farmer",
                "id": cur.lastrowid,
                "name": name,
                "phone": phone,
                "village": village,
                "district": district,
            }
            session["user"] = user
            return jsonify({"user": user}), 201

        elif role == "buyer":
            address = (data.get("address") or "").strip()
            buyer_type = data.get("buyer_type") or "Individual"
            cur = conn.execute(
                """INSERT INTO Buyer (name, phone, email, address, buyer_type)
                   VALUES (?, ?, ?, ?, ?)""",
                (name, phone, email, address, buyer_type),
            )
            conn.commit()
            user = {
                "role": "buyer",
                "id": cur.lastrowid,
                "name": name,
                "phone": phone,
                "buyer_type": buyer_type,
            }
            session["user"] = user
            return jsonify({"user": user}), 201
        else:
            return jsonify({"error": "Invalid role."}), 400
    except sqlite3.IntegrityError as e:
        return jsonify({"error": f"Database constraint violated: {str(e)}"}), 400
    finally:
        conn.close()


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.pop("user", None)
    return jsonify({"ok": True})


@app.route("/api/categories")
def categories():
    conn = get_db()
    try:
        rows = conn.execute("SELECT category_id, category_name FROM Category ORDER BY category_name").fetchall()
        return jsonify({"categories": rows_to_list(rows)})
    finally:
        conn.close()


@app.route("/api/marketplace")
def marketplace():
    category = request.args.get("category", "").strip()
    district = request.args.get("district", "").strip()
    organic = request.args.get("organic", "").strip()
    q = request.args.get("q", "").strip()
    sort = request.args.get("sort", "price_asc").strip()

    sql = """
        SELECT v.*, COALESCE(r.avg_rating, 0) AS avg_rating, COALESCE(r.reviews, 0) AS reviews
        FROM vw_available_produce v
        LEFT JOIN vw_product_ratings r ON v.product_id = r.product_id
        WHERE 1=1
    """
    params = []
    if category:
        sql += " AND v.category = ?"
        params.append(category)
    if district:
        sql += " AND v.district = ?"
        params.append(district)
    if organic == "1":
        sql += " AND v.is_organic = 1"
    if q:
        sql += " AND (v.produce LIKE ? OR v.farmer LIKE ? OR v.village LIKE ?)"
        like = f"%{q}%"
        params.extend([like, like, like])

    order_map = {
        "price_asc": "v.price_per_unit ASC",
        "price_desc": "v.price_per_unit DESC",
        "rating_desc": "avg_rating DESC, v.price_per_unit ASC",
        "harvest_desc": "v.harvest_date DESC",
    }
    sql += f" ORDER BY {order_map.get(sort, 'v.price_per_unit ASC')}"

    conn = get_db()
    try:
        rows = conn.execute(sql, params).fetchall()
        districts = conn.execute("SELECT DISTINCT district FROM vw_available_produce WHERE district IS NOT NULL ORDER BY district").fetchall()
        stats = {
            "farmers": conn.execute("SELECT COUNT(*) FROM Farmer").fetchone()[0],
            "listings": conn.execute("SELECT COUNT(*) FROM vw_available_produce").fetchone()[0],
            "organic": conn.execute("SELECT COUNT(*) FROM vw_available_produce WHERE is_organic = 1").fetchone()[0],
            "orders": conn.execute("SELECT COUNT(*) FROM Orders").fetchone()[0],
        }
        return jsonify({
            "items": rows_to_list(rows),
            "districts": [d["district"] for d in districts],
            "stats": stats,
        })
    finally:
        conn.close()


@app.route("/api/products/<int:product_id>/reviews")
def product_reviews(product_id):
    conn = get_db()
    try:
        rows = conn.execute(
            """SELECT r.review_id, r.rating, r.comment, r.review_date, b.name AS buyer_name, b.buyer_type
               FROM Review r
               JOIN Buyer b ON r.buyer_id = b.buyer_id
               WHERE r.product_id = ?
               ORDER BY r.review_id DESC""",
            (product_id,),
        ).fetchall()
        return jsonify({"reviews": rows_to_list(rows)})
    finally:
        conn.close()


@app.route("/api/orders", methods=["POST"])
def create_order():
    user = session.get("user")
    if not user or user.get("role") != "buyer":
        return jsonify({"error": "Please sign in as a Buyer to place an order."}), 401

    data = request.get_json(silent=True) or {}
    items = data.get("items") or []
    method = data.get("method") or "UPI"

    if not items:
        return jsonify({"error": "Your cart is empty."}), 400

    conn = get_db()
    try:
        conn.execute("BEGIN")
        total_amount = 0.0
        verified_items = []

        for item in items:
            pid = int(item.get("product_id"))
            qty = int(item.get("quantity"))
            if qty <= 0:
                raise ValueError("Order quantity must be greater than 0.")

            prod = conn.execute(
                "SELECT product_id, name, price_per_unit, quantity_available FROM Product WHERE product_id = ?",
                (pid,),
            ).fetchone()
            if not prod:
                raise ValueError(f"Product #{pid} not found.")
            if prod["quantity_available"] < qty:
                raise ValueError(f"Insufficient stock for {prod['name']} (available: {prod['quantity_available']}).")

            line_total = float(prod["price_per_unit"]) * qty
            total_amount += line_total
            verified_items.append((pid, qty, float(prod["price_per_unit"])))

        cur = conn.execute(
            "INSERT INTO Orders (buyer_id, status, total_amount) VALUES (?, 'Placed', ?)",
            (user["id"], round(total_amount, 2)),
        )
        order_id = cur.lastrowid

        for pid, qty, unit_price in verified_items:
            conn.execute(
                "INSERT INTO Order_Item (order_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)",
                (order_id, pid, qty, unit_price),
            )
            conn.execute(
                "UPDATE Product SET quantity_available = quantity_available - ? WHERE product_id = ?",
                (qty, pid),
            )

        conn.execute(
            "INSERT INTO Payment (order_id, amount, method, status) VALUES (?, ?, ?, 'Pending')",
            (order_id, round(total_amount, 2), method),
        )

        conn.commit()
        return jsonify({"order_id": order_id, "total_amount": round(total_amount, 2)}), 201
    except (ValueError, sqlite3.Error) as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        conn.close()


@app.route("/api/buyer/orders")
def buyer_orders():
    user = session.get("user")
    if not user or user.get("role") != "buyer":
        return jsonify({"error": "Buyer authentication required."}), 401

    conn = get_db()
    try:
        orders = conn.execute(
            """SELECT o.order_id, o.order_date, o.status AS order_status, o.total_amount,
                      p.payment_id, p.method, p.status AS payment_status
               FROM Orders o
               LEFT JOIN Payment p ON o.order_id = p.order_id
               WHERE o.buyer_id = ?
               ORDER BY o.order_id DESC""",
            (user["id"],),
        ).fetchall()

        result = []
        for o in orders:
            od = dict(o)
            items = conn.execute(
                """SELECT oi.order_item_id, oi.product_id, pr.name AS produce, pr.unit,
                          oi.quantity, oi.unit_price, f.name AS farmer
                   FROM Order_Item oi
                   JOIN Product pr ON oi.product_id = pr.product_id
                   JOIN Farmer f ON pr.farmer_id = f.farmer_id
                   WHERE oi.order_id = ?""",
                (o["order_id"],),
            ).fetchall()
            od["items"] = rows_to_list(items)
            result.append(od)

        return jsonify({"orders": result})
    finally:
        conn.close()


@app.route("/api/buyer/payments/<int:order_id>/pay", methods=["POST"])
def pay_order(order_id):
    user = session.get("user")
    if not user or user.get("role") != "buyer":
        return jsonify({"error": "Buyer authentication required."}), 401

    data = request.get_json(silent=True) or {}
    method = data.get("method") or "UPI"

    conn = get_db()
    try:
        order = conn.execute(
            "SELECT order_id, buyer_id FROM Orders WHERE order_id = ? AND buyer_id = ?",
            (order_id, user["id"]),
        ).fetchone()
        if not order:
            return jsonify({"error": "Order not found."}), 404

        conn.execute(
            "UPDATE Payment SET status = 'Paid', method = ?, payment_date = DATETIME('now') WHERE order_id = ?",
            (method, order_id),
        )
        conn.execute("UPDATE Orders SET status = 'Confirmed' WHERE order_id = ? AND status = 'Placed'", (order_id,))
        conn.commit()
        return jsonify({"ok": True})
    except sqlite3.Error as e:
        conn.rollback()
        return jsonify({"error": str(e)}), 400
    finally:
        conn.close()


@app.route("/api/buyer/reviews", methods=["POST"])
def create_review():
    user = session.get("user")
    if not user or user.get("role") != "buyer":
        return jsonify({"error": "Buyer authentication required."}), 401

    data = request.get_json(silent=True) or {}
    product_id = data.get("product_id")
    rating = data.get("rating")
    comment = (data.get("comment") or "").strip()

    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO Review (buyer_id, product_id, rating, comment) VALUES (?, ?, ?, ?)",
            (user["id"], product_id, rating, comment),
        )
        conn.commit()
        return jsonify({"ok": True}), 201
    except sqlite3.Error as e:
        return jsonify({"error": f"Database constraint violated: {str(e)}"}), 400
    finally:
        conn.close()


@app.route("/api/farmer/dashboard")
def farmer_dashboard():
    user = session.get("user")
    if not user or user.get("role") != "farmer":
        return jsonify({"error": "Farmer authentication required."}), 401

    conn = get_db()
    try:
        products = conn.execute(
            """SELECT p.*, c.category_name AS category
               FROM Product p
               JOIN Category c ON p.category_id = c.category_id
               WHERE p.farmer_id = ?
               ORDER BY p.product_id DESC""",
            (user["id"],),
        ).fetchall()

        earnings = conn.execute(
            "SELECT * FROM vw_farmer_earnings WHERE farmer_id = ?",
            (user["id"],),
        ).fetchone()

        order_items = conn.execute(
            """SELECT oi.order_id, o.order_date, o.status AS order_status,
                      p.name AS produce, p.unit, oi.quantity, oi.unit_price,
                      (oi.quantity * oi.unit_price) AS line_total,
                      b.name AS buyer_name, b.buyer_type
               FROM Order_Item oi
               JOIN Orders o ON oi.order_id = o.order_id
               JOIN Buyer b ON o.buyer_id = b.buyer_id
               JOIN Product p ON oi.product_id = p.product_id
               WHERE p.farmer_id = ?
               ORDER BY oi.order_id DESC""",
            (user["id"],),
        ).fetchall()

        return jsonify({
            "products": rows_to_list(products),
            "earnings": row_to_dict(earnings),
            "order_items": rows_to_list(order_items),
        })
    finally:
        conn.close()


@app.route("/api/farmer/products", methods=["POST"])
def add_product():
    user = session.get("user")
    if not user or user.get("role") != "farmer":
        return jsonify({"error": "Farmer authentication required."}), 401

    data = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        cur = conn.execute(
            """INSERT INTO Product (farmer_id, category_id, name, unit, price_per_unit, quantity_available, harvest_date, is_organic)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                user["id"],
                data.get("category_id"),
                (data.get("name") or "").strip(),
                (data.get("unit") or "kg").strip(),
                data.get("price_per_unit"),
                data.get("quantity_available"),
                data.get("harvest_date") or None,
                1 if data.get("is_organic") else 0,
            ),
        )
        conn.commit()
        return jsonify({"product_id": cur.lastrowid}), 201
    except sqlite3.Error as e:
        return jsonify({"error": f"Database constraint violated: {str(e)}"}), 400
    finally:
        conn.close()


@app.route("/api/farmer/products/<int:product_id>", methods=["PATCH", "DELETE"])
def manage_product(product_id):
    user = session.get("user")
    if not user or user.get("role") != "farmer":
        return jsonify({"error": "Farmer authentication required."}), 401

    conn = get_db()
    try:
        if request.method == "DELETE":
            cur = conn.execute(
                "DELETE FROM Product WHERE product_id = ? AND farmer_id = ?",
                (product_id, user["id"]),
            )
            conn.commit()
            if cur.rowcount == 0:
                return jsonify({"error": "Product not found."}), 404
            return jsonify({"ok": True})

        data = request.get_json(silent=True) or {}
        conn.execute(
            """UPDATE Product
               SET price_per_unit = COALESCE(?, price_per_unit),
                   quantity_available = COALESCE(?, quantity_available),
                   is_organic = COALESCE(?, is_organic)
               WHERE product_id = ? AND farmer_id = ?""",
            (
                data.get("price_per_unit"),
                data.get("quantity_available"),
                data.get("is_organic"),
                product_id,
                user["id"],
            ),
        )
        conn.commit()
        return jsonify({"ok": True})
    except sqlite3.Error as e:
        return jsonify({"error": f"Database constraint violated: {str(e)}"}), 400
    finally:
        conn.close()


@app.route("/api/admin/reports")
def admin_reports():
    user = session.get("user")
    if not user or user.get("role") != "admin":
        return jsonify({"error": "Admin authentication required."}), 401

    conn = get_db()
    try:
        vw_produce = conn.execute("SELECT * FROM vw_available_produce").fetchall()
        vw_earnings = conn.execute("SELECT * FROM vw_farmer_earnings ORDER BY total_earned DESC").fetchall()
        vw_ratings = conn.execute("SELECT * FROM vw_product_ratings ORDER BY avg_rating DESC").fetchall()
        district_organic = conn.execute(
            """SELECT f.district,
                      COUNT(p.product_id) AS organic_listings,
                      COALESCE(SUM(p.quantity_available), 0) AS total_stock
               FROM Product p
               JOIN Farmer f ON p.farmer_id = f.farmer_id
               WHERE p.is_organic = 1
               GROUP BY f.district"""
        ).fetchall()
        orders = conn.execute(
            """SELECT o.order_id, o.order_date, o.status AS order_status, o.total_amount,
                      b.name AS buyer_name, p.method, p.status AS payment_status
               FROM Orders o
               JOIN Buyer b ON o.buyer_id = b.buyer_id
               LEFT JOIN Payment p ON o.order_id = p.order_id
               ORDER BY o.order_id DESC"""
        ).fetchall()

        return jsonify({
            "vw_available_produce": rows_to_list(vw_produce),
            "vw_farmer_earnings": rows_to_list(vw_earnings),
            "vw_product_ratings": rows_to_list(vw_ratings),
            "district_organic": rows_to_list(district_organic),
            "orders": rows_to_list(orders),
        })
    finally:
        conn.close()


@app.route("/api/admin/orders/<int:order_id>", methods=["PATCH"])
def admin_update_order(order_id):
    user = session.get("user")
    if not user or user.get("role") != "admin":
        return jsonify({"error": "Admin authentication required."}), 401

    data = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        if "order_status" in data:
            conn.execute("UPDATE Orders SET status = ? WHERE order_id = ?", (data["order_status"], order_id))
        if "payment_status" in data:
            conn.execute("UPDATE Payment SET status = ? WHERE order_id = ?", (data["payment_status"], order_id))
        conn.commit()
        return jsonify({"ok": True})
    except sqlite3.Error as e:
        return jsonify({"error": str(e)}), 400
    finally:
        conn.close()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
