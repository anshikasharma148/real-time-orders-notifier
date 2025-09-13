const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const morgan = require('morgan');
const cors = require('cors');
const dotenv = require('dotenv');

const { connect, db: getDb, close } = require('./db');

dotenv.config();

const PORT = parseInt(process.env.PORT || '4000', 10);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim());

async function start() {
  await connect();
  const database = getDb();

  const app = express();
  app.use(morgan('dev'));
  app.use(express.json());

  app.use(cors({
    origin: (_, callback) => { callback(null, true); },
  }));

  app.locals.db = database;

  const ordersRouter = require('./routes/orders');
  app.use('/api/orders', ordersRouter);

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: ALLOWED_ORIGINS,
      methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
  });

  io.on('connection', (socket) => {
    console.log('Socket connected:', socket.id);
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

  const collection = database.collection('orders');

  const pipeline = [
    {
      $match: {
        'ns.db': process.env.DB_NAME || 'orders_db',
        'ns.coll': 'orders'
      }
    }
  ];

  console.log('Opening change stream on orders collection...');
  const changeStream = collection.watch(pipeline, { fullDocument: 'updateLookup' });

  changeStream.on('change', (change) => {
    try {
      const payload = {
        operationType: change.operationType,
        documentKey: change.documentKey || null,
        fullDocument: change.fullDocument || null,
        updateDescription: change.updateDescription || null,
        clusterTime: change.clusterTime || null
      };
      console.log(`Change: ${payload.operationType}`, payload.documentKey ? payload.documentKey._id : '');
      io.emit('orders:change', payload);
    } catch (err) {
      console.error('Error handling change stream event', err);
    }
  });

  changeStream.on('error', (err) => {
    console.error('Change stream error', err);
  });

  changeStream.on('close', () => {
    console.warn('Change stream closed');
  });

  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });

  async function shutdown() {
    console.log('Shutting down gracefully...');
    try {
      server.close(() => console.log('HTTP server closed'));
      try { await changeStream.close(); } catch (_) {}
      try { await close(); } catch (_) {}
      try { io.close(); } catch (_) {}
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
