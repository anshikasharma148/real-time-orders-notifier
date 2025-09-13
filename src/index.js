/**
 * src/index.js
 * Main server: Express + Socket.IO + MongoDB change stream
 *
 * Features:
 * - REST endpoints for CRUD on orders (routes/orders.js)
 * - Opens a change stream on the 'orders' collection with fullDocument: 'updateLookup'
 * - Emits real-time events via Socket.IO to connected clients
 * - Graceful shutdown
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const morgan = require('morgan');
const cors = require('cors');
const dotenv = require('dotenv');

const { connect, db: getDb, close, client } = require('./db');

dotenv.config();

const PORT = parseInt(process.env.PORT || '4000', 10);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim());

async function start() {
  // Connect to MongoDB
  await connect();
  const database = getDb();

  const app = express();
  app.use(morgan('dev'));
  app.use(express.json());

  // CORS for REST + Socket.IO
  app.use(cors({
    origin: (_, callback) => { callback(null, true); }, // allow all; socket.io restricts origins separately
  }));

  // Attach db to app for routes
  app.locals.db = database;

  // Routes
  const ordersRouter = require('./routes/orders');
  app.use('/api/orders', ordersRouter);

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  // HTTP + Socket.IO
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: ALLOWED_ORIGINS,
      methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
  });

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);

    // (Optional) allow clients to join rooms by order id or customer id in future
    socket.on('joinRoom', (room) => {
      console.log(`Socket ${socket.id} joining room ${room}`);
      socket.join(room);
    });

    socket.on('leaveRoom', (room) => {
      socket.leave(room);
    });

    socket.on('disconnect', (reason) => {
      console.log('Socket disconnected', socket.id, reason);
    });
  });

  // Start change stream on 'orders' collection
  const collection = database.collection('orders');

  // pipeline to narrow events - here we leave it open to all
  const pipeline = [
    {
      $match: {
        // you can further filter on operationType if needed
        // e.g., 'operationType': { $in: ['insert','update','delete'] }
        'ns.db': process.env.DB_NAME || 'orders_db',
        'ns.coll': 'orders'
      }
    }
  ];

  console.log('Opening change stream on orders collection...');
  const changeStream = collection.watch(pipeline, { fullDocument: 'updateLookup' });

  changeStream.on('change', (change) => {
    try {
      // change.operationType: insert, update, replace, delete, invalidate, drop
      const payload = {
        operationType: change.operationType,
        documentKey: change.documentKey || null,
        fullDocument: change.fullDocument || null,
        updateDescription: change.updateDescription || null,
        clusterTime: change.clusterTime || null
      };

      // Log key info
      console.log(`Change: ${payload.operationType}`, payload.documentKey ? payload.documentKey._id : '');

      // Broadcast to all clients. For per-customer scoping, emit to specific rooms instead.
      io.emit('orders:change', payload);
    } catch (err) {
      console.error('Error handling change stream event', err);
    }
  });

  changeStream.on('error', (err) => {
    console.error('Change stream error', err);
    // application-specific strategy: restart change stream, alert, or exit
  });

  changeStream.on('close', () => {
    console.warn('Change stream closed');
  });

  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });

  /**
   * Graceful shutdown
   */
  async function shutdown() {
    console.log('Shutting down gracefully...');
    try {
      // Stop accepting new connections
      server.close(() => console.log('HTTP server closed'));

      // Close change stream
      try { await changeStream.close(); } catch (_) { /* ignore */ }

      // Close mongo client
      try { await close(); } catch (_) { /* ignore */ }

      // Close Socket.IO
      try { io.close(); } catch (_) { /* ignore */ }

      process.exit(0);
    } catch (err) {
      console.error('Shutdown error', err);
      process.exit(1);
    }
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
