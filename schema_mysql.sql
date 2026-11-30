-- Local Farmers' Produce Marketplace (farmers_db)
-- Exact MySQL 8 DDL, Views, and Sample Data from DBMS Mini-Project Deck

CREATE DATABASE IF NOT EXISTS farmers_db;
USE farmers_db;

CREATE TABLE Farmer (
  farmer_id       INT PRIMARY KEY AUTO_INCREMENT,
  name            VARCHAR(100) NOT NULL,
  phone           VARCHAR(15)  UNIQUE NOT NULL,
  email           VARCHAR(100) UNIQUE,
  village         VARCHAR(100),
  district        VARCHAR(50),
  state           VARCHAR(50),
  farm_size_acres DECIMAL(6,2) CHECK (farm_size_acres > 0),
  registered_on   DATE DEFAULT (CURRENT_DATE)
);

CREATE TABLE Buyer (
  buyer_id   INT PRIMARY KEY AUTO_INCREMENT,
  name       VARCHAR(100) NOT NULL,
  phone      VARCHAR(15)  UNIQUE NOT NULL,
  email      VARCHAR(100) UNIQUE,
  address    VARCHAR(255),
  buyer_type ENUM('Individual','Restaurant','Retailer') DEFAULT 'Individual'
);

CREATE TABLE Category (
  category_id   INT PRIMARY KEY AUTO_INCREMENT,
  category_name VARCHAR(50) UNIQUE NOT NULL
);

CREATE TABLE Product (
  product_id         INT PRIMARY KEY AUTO_INCREMENT,
  farmer_id          INT NOT NULL,
  category_id        INT NOT NULL,
  name               VARCHAR(100) NOT NULL,
  unit               VARCHAR(20)  NOT NULL,
  price_per_unit     DECIMAL(10,2) CHECK (price_per_unit > 0),
  quantity_available INT CHECK (quantity_available >= 0),
  harvest_date       DATE,
  is_organic         BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (farmer_id) REFERENCES Farmer(farmer_id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES Category(category_id)
);

CREATE TABLE Orders (
  order_id     INT PRIMARY KEY AUTO_INCREMENT,
  buyer_id     INT NOT NULL,
  order_date   DATETIME DEFAULT CURRENT_TIMESTAMP,
  status       ENUM('Placed','Confirmed','Delivered','Cancelled') DEFAULT 'Placed',
  total_amount DECIMAL(10,2) DEFAULT 0,
  FOREIGN KEY (buyer_id) REFERENCES Buyer(buyer_id)
);

CREATE TABLE Order_Item (
  order_item_id INT PRIMARY KEY AUTO_INCREMENT,
  order_id      INT NOT NULL,
  product_id    INT NOT NULL,
  quantity      INT NOT NULL CHECK (quantity > 0),
  unit_price    DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES Orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES Product(product_id)
);

CREATE TABLE Payment (
  payment_id   INT PRIMARY KEY AUTO_INCREMENT,
  order_id     INT UNIQUE NOT NULL,
  amount       DECIMAL(10,2) NOT NULL,
  method       ENUM('UPI','Cash','Card','Net Banking'),
  payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
  status       ENUM('Paid','Pending','Failed') DEFAULT 'Pending',
  FOREIGN KEY (order_id) REFERENCES Orders(order_id)
);

CREATE TABLE Review (
  review_id   INT PRIMARY KEY AUTO_INCREMENT,
  buyer_id    INT NOT NULL,
  product_id  INT NOT NULL,
  rating      INT CHECK (rating BETWEEN 1 AND 5),
  comment     VARCHAR(500),
  review_date DATE DEFAULT (CURRENT_DATE),
  FOREIGN KEY (buyer_id) REFERENCES Buyer(buyer_id),
  FOREIGN KEY (product_id) REFERENCES Product(product_id)
);

-- Views
CREATE OR REPLACE VIEW vw_available_produce AS
SELECT p.product_id, p.name AS produce, c.category_name AS category,
       p.unit, p.price_per_unit, p.quantity_available, p.harvest_date, p.is_organic,
       f.farmer_id, f.name AS farmer, f.village, f.district, f.state
FROM Product p
JOIN Farmer f ON p.farmer_id = f.farmer_id
JOIN Category c ON p.category_id = c.category_id
WHERE p.quantity_available > 0;

CREATE OR REPLACE VIEW vw_farmer_earnings AS
SELECT f.farmer_id, f.name AS farmer, f.village, f.district,
       COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_earned,
       COUNT(DISTINCT oi.order_id) AS orders_fulfilled
FROM Farmer f
LEFT JOIN Product p ON f.farmer_id = p.farmer_id
LEFT JOIN Order_Item oi ON p.product_id = oi.product_id
GROUP BY f.farmer_id, f.name, f.village, f.district;

CREATE OR REPLACE VIEW vw_product_ratings AS
SELECT p.product_id, p.name AS produce,
       ROUND(AVG(r.rating), 2) AS avg_rating,
       COUNT(r.review_id) AS reviews
FROM Product p
LEFT JOIN Review r ON p.product_id = r.product_id
GROUP BY p.product_id, p.name;

-- Sample Data (Appendix C)
INSERT INTO Farmer (name, phone, village, district, state, farm_size_acres) VALUES
 ('Ramesh Behera','9000000001','Balianta','Khordha','Odisha',4.50),
 ('Sita Devi','9000000002','Jatni','Khordha','Odisha',2.00),
 ('Mohan Pradhan','9000000003','Nimapada','Puri','Odisha',6.25);

INSERT INTO Buyer (name, phone, address, buyer_type) VALUES
 ('Green Leaf Restaurant','9111111111','Saheed Nagar, Bhubaneswar','Restaurant'),
 ('Anil Mohanty','9222222222','Patia, Bhubaneswar','Individual');

INSERT INTO Category (category_name) VALUES ('Vegetable'),('Fruit'),('Grain'),('Dairy');

INSERT INTO Product (farmer_id, category_id, name, unit, price_per_unit, quantity_available, harvest_date, is_organic) VALUES
 (1,1,'Tomato','kg',30.00,200,'2026-10-20',TRUE),
 (1,1,'Potato','kg',25.00,500,'2026-10-18',FALSE),
 (2,2,'Mango','kg',60.00,150,'2026-10-15',TRUE),
 (3,3,'Rice','kg',48.00,800,'2026-10-10',FALSE);

INSERT INTO Orders (buyer_id, status, total_amount) VALUES (1,'Delivered',2250.00);
INSERT INTO Order_Item (order_id, product_id, quantity, unit_price) VALUES (1,1,50,30.00),(1,3,15,60.00);
INSERT INTO Payment (order_id, amount, method, status) VALUES (1,2400.00,'UPI','Paid');
INSERT INTO Review (buyer_id, product_id, rating, comment) VALUES
 (1,1,5,'Fresh and firm, delivered in time'),
 (2,3,4,'Sweet mangoes, small box');
