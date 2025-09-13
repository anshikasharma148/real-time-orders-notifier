Real-Time Orders Notifier Backend
Objective

This project implements a real-time order management system backend using Node.js, Express, MongoDB, and WebSockets.
It allows clients to create, read, update, and delete orders (CRUD) while also providing real-time order updates via WebSocket connections.

Approach

Node.js + Express → RESTful API for CRUD operations

MongoDB → Stores order data (customer name, product, status, timestamps)

WebSockets (ws) → Enables real-time updates when orders are created/updated/deleted

Separation of Concerns → API routes for persistence and WebSocket server for live updates

This ensures scalability, speed, and real-time communication without needing page reloads or repeated polling.

How to Run

Clone the repository

git clone <https://github.com/anshikasharma148/real-time-orders-notifier>
cd real_time_orders/backend


Install dependencies

npm install


Start MongoDB locally
(make sure mongod is running on default port 27017)

Run the backend

node server.js


The backend will start at:

REST API → http://localhost:4000/api/orders

WebSocket → ws://localhost:4000

CRUD API Usage
Create an Order
curl -X POST http://localhost:4000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"customer_name":"Alice","product_name":"Laptop","status":"pending"}'

Get All Orders
curl http://localhost:4000/api/orders

Update an Order
curl -X PUT http://localhost:4000/api/orders/<order_id> \
  -H "Content-Type: application/json" \
  -d '{"status":"shipped"}'

Delete an Order
curl -X DELETE http://localhost:4000/api/orders/<order_id>

Real-Time Updates

Clients can connect to the WebSocket server at ws://localhost:4000.

When an order is added, updated, or deleted, all connected clients receive the updated order data instantly.

Why This Method

Express → Lightweight and widely used for REST APIs

MongoDB → Flexible schema, ideal for order records

WebSockets → Provides instant notifications instead of polling

Simple, scalable, and extendable → Can be integrated into any frontend (React/Next.js, Flutter, etc.)