import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "farmers_db.sqlite")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    if os.path.exists(DB_PATH):
        return

    conn = get_db()
    cur = conn.cursor()

    cur.executescript("""
    PRAGMA foreign_keys = ON;

    CREATE TABLE Farmer (
      farmer_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      name            TEXT NOT NULL,
      phone           TEXT UNIQUE NOT NULL,
      email           TEXT UNIQUE,
      village         TEXT,
      district        TEXT,
      state           TEXT,
      farm_size_acres REAL CHECK (farm_size_acres > 0),
      registered_on   TEXT DEFAULT (DATE('now'))
    );

    CREATE TABLE Buyer (
      buyer_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT NOT NULL,
      phone      TEXT UNIQUE NOT NULL,
      email      TEXT UNIQUE,
      address    TEXT,
      buyer_type TEXT DEFAULT 'Individual' CHECK (buyer_type IN ('Individual','Restaurant','Retailer'))
    );

    CREATE TABLE Category (
      category_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE Product (
      product_id         INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id          INTEGER NOT NULL,
      category_id        INTEGER NOT NULL,
      name               TEXT NOT NULL,
      unit               TEXT NOT NULL,
      price_per_unit     REAL NOT NULL CHECK (price_per_unit > 0),
      quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
      harvest_date       TEXT,
      is_organic         INTEGER DEFAULT 0 CHECK (is_organic IN (0, 1)),
      FOREIGN KEY (farmer_id) REFERENCES Farmer(farmer_id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES Category(category_id)
    );

    CREATE TABLE Orders (
      order_id     INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id     INTEGER NOT NULL,
      order_date   TEXT DEFAULT (DATETIME('now')),
      status       TEXT DEFAULT 'Placed' CHECK (status IN ('Placed','Confirmed','Delivered','Cancelled')),
      total_amount REAL DEFAULT 0,
      FOREIGN KEY (buyer_id) REFERENCES Buyer(buyer_id)
    );

    CREATE TABLE Order_Item (
      order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id      INTEGER NOT NULL,
      product_id    INTEGER NOT NULL,
      quantity      INTEGER NOT NULL CHECK (quantity > 0),
      unit_price    REAL NOT NULL CHECK (unit_price > 0),
      FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES Product(product_id)
    );

    CREATE TABLE Payment (
      payment_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id     INTEGER UNIQUE NOT NULL,
      amount       REAL NOT NULL,
      method       TEXT CHECK (method IN ('UPI','Cash','Card','Net Banking')),
      payment_date TEXT DEFAULT (DATETIME('now')),
      status       TEXT DEFAULT 'Pending' CHECK (status IN ('Paid','Pending','Failed')),
      FOREIGN KEY (order_id) REFERENCES Orders(order_id)
    );

    CREATE TABLE Review (
      review_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      buyer_id    INTEGER NOT NULL,
      product_id  INTEGER NOT NULL,
      rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment     TEXT,
      review_date TEXT DEFAULT (DATE('now')),
      FOREIGN KEY (buyer_id) REFERENCES Buyer(buyer_id),
      FOREIGN KEY (product_id) REFERENCES Product(product_id)
    );

    -- 3 Reporting Views from Presentation
    CREATE VIEW vw_available_produce AS
    SELECT p.product_id, p.name AS produce, c.category_id, c.category_name AS category,
           p.unit, p.price_per_unit, p.quantity_available, p.harvest_date, p.is_organic,
           f.farmer_id, f.name AS farmer, f.village, f.district, f.state
    FROM Product p
    JOIN Farmer f ON p.farmer_id = f.farmer_id
    JOIN Category c ON p.category_id = c.category_id
    WHERE p.quantity_available > 0;

    CREATE VIEW vw_farmer_earnings AS
    SELECT f.farmer_id, f.name AS farmer, f.village, f.district,
           COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_earned,
           COUNT(DISTINCT oi.order_id) AS orders_fulfilled
    FROM Farmer f
    LEFT JOIN Product p ON f.farmer_id = p.farmer_id
    LEFT JOIN Order_Item oi ON p.product_id = oi.product_id
    GROUP BY f.farmer_id, f.name, f.village, f.district;

    CREATE VIEW vw_product_ratings AS
    SELECT p.product_id, p.name AS produce,
           ROUND(AVG(r.rating), 2) AS avg_rating,
           COUNT(r.review_id) AS reviews
    FROM Product p
    LEFT JOIN Review r ON p.product_id = r.product_id
    GROUP BY p.product_id, p.name;

    -- Sample Data (Appendix C)
    INSERT INTO Farmer (name, phone, email, village, district, state, farm_size_acres) VALUES
      ('Ramesh Behera','9000000001','ramesh@farm.in','Balianta','Khordha','Odisha',4.50),
      ('Sita Devi','9000000002','sita@farm.in','Jatni','Khordha','Odisha',2.00),
      ('Mohan Pradhan','9000000003','mohan@farm.in','Nimapada','Puri','Odisha',6.25);

    INSERT INTO Buyer (name, phone, email, address, buyer_type) VALUES
      ('Green Leaf Restaurant','9111111111','orders@greenleaf.in','Saheed Nagar, Bhubaneswar','Restaurant'),
      ('Anil Mohanty','9222222222','anil@home.in','Patia, Bhubaneswar','Individual');

    INSERT INTO Category (category_name) VALUES ('Vegetable'),('Fruit'),('Grain'),('Dairy');

    INSERT INTO Product (farmer_id, category_id, name, unit, price_per_unit, quantity_available, harvest_date, is_organic) VALUES
      (1,1,'Tomato','kg',30.00,200,'2026-10-20',1),
      (1,1,'Potato','kg',25.00,500,'2026-10-18',0),
      (2,2,'Mango','kg',60.00,150,'2026-10-15',1),
      (3,3,'Rice','kg',48.00,800,'2026-10-10',0),
      (1,1,'Brinjal','kg',35.00,120,'2026-10-21',1),
      (2,2,'Banana','dozen',50.00,90,'2026-10-19',0),
      (3,4,'Fresh Cow Milk','litre',55.00,60,'2026-10-22',1),
      (2,1,'Green Peas','kg',70.00,80,'2026-10-20',1);

    INSERT INTO Orders (buyer_id, status, total_amount) VALUES (1,'Delivered',2400.00);
    INSERT INTO Order_Item (order_id, product_id, quantity, unit_price) VALUES (1,1,50,30.00),(1,3,15,60.00);
    INSERT INTO Payment (order_id, amount, method, status) VALUES (1,2400.00,'UPI','Paid');
    INSERT INTO Review (buyer_id, product_id, rating, comment) VALUES
      (1,1,5,'Fresh and firm, delivered in time'),
      (2,3,4,'Sweet mangoes, small box');
    """)

    conn.commit()
    conn.close()
