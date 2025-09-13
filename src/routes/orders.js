/**
 * routes/orders.js
 * CRUD endpoints for orders collection — useful for testing change streams.
 *
 * Schema (Mongo document):
 * {
 *   customer_name: string,
 *   product_name: string,
 *   status: 'pending'|'shipped'|'delivered',
 *   updated_at: ISODate
 * }
 */

const express = require('express');
const { ObjectId } = require('mongodb');

const router = express.Router();

const VALID_STATUSES = new Set(['pending', 'shipped', 'delivered']);

// helper to validate body
function validateOrderPayload(payload) {
  if (!payload) return { ok: false, message: 'Missing body' };
  const { customer_name, product_name, status } = payload;
  if (!customer_name || typeof customer_name !== 'string') {
    return { ok: false, message: 'customer_name is required and must be a string' };
  }
  if (!product_name || typeof product_name !== 'string') {
    return { ok: false, message: 'product_name is required and must be a string' };
  }
  if (!status || typeof status !== 'string' || !VALID_STATUSES.has(status)) {
    return { ok: false, message: `status is required and must be one of ${Array.from(VALID_STATUSES).join(', ')}` };
  }
  return { ok: true };
}

/**
 * GET /api/orders
 * Optional query: ?limit=50
 */
router.get('/', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const limit = Math.min(parseInt(req.query.limit || '200', 10) || 200, 1000);
    const docs = await db.collection('orders')
      .find()
      .sort({ updated_at: -1 })
      .limit(limit)
      .toArray();
    res.json(docs);
  } catch (err) {
    console.error('GET /api/orders error', err);
    res.status(500).json({ error: 'failed to fetch orders' });
  }
});

/**
 * GET /api/orders/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.params.id;
    const _id = ObjectId.isValid(id) ? new ObjectId(id) : null;
    if (!_id) return res.status(400).json({ error: 'invalid id' });
    const doc = await db.collection('orders').findOne({ _id });
    if (!doc) return res.status(404).json({ error: 'not found' });
    res.json(doc);
  } catch (err) {
    console.error('GET /api/orders/:id error', err);
    res.status(500).json({ error: 'failed to fetch order' });
  }
});

/**
 * POST /api/orders
 * body: { customer_name, product_name, status }
 */
router.post('/', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const payload = req.body;
    const v = validateOrderPayload(payload);
    if (!v.ok) return res.status(400).json({ error: v.message });

    const order = {
      customer_name: payload.customer_name,
      product_name: payload.product_name,
      status: payload.status,
      updated_at: new Date()
    };

    const result = await db.collection('orders').insertOne(order);
    res.status(201).json({ insertedId: result.insertedId, order });
  } catch (err) {
    console.error('POST /api/orders error', err);
    res.status(500).json({ error: 'failed to create order' });
  }
});

/**
 * PUT /api/orders/:id
 * body: partial or full update: { customer_name?, product_name?, status? }
 * We set updated_at to now.
 */
router.put('/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.params.id;
    const _id = ObjectId.isValid(id) ? new ObjectId(id) : null;
    if (!_id) return res.status(400).json({ error: 'invalid id' });

    const payload = req.body;
    if (!payload || Object.keys(payload).length === 0) {
      return res.status(400).json({ error: 'body required to update' });
    }

    // if status present validate
    if (payload.status && !VALID_STATUSES.has(payload.status)) {
      return res.status(400).json({ error: `invalid status. allowed: ${Array.from(VALID_STATUSES).join(', ')}` });
    }

    const updateDoc = {
      $set: {
        ...('customer_name' in payload ? { customer_name: payload.customer_name } : {}),
        ...('product_name' in payload ? { product_name: payload.product_name } : {}),
        ...('status' in payload ? { status: payload.status } : {}),
        updated_at: new Date()
      }
    };

    const result = await db.collection('orders').updateOne({ _id }, updateDoc);
    if (result.matchedCount === 0) return res.status(404).json({ error: 'not found' });

    res.json({ matchedCount: result.matchedCount, modifiedCount: result.modifiedCount });
  } catch (err) {
    console.error('PUT /api/orders/:id error', err);
    res.status(500).json({ error: 'failed to update order' });
  }
});

/**
 * DELETE /api/orders/:id
 */
router.delete('/:id', async (req, res) => {
  try {
    const db = req.app.locals.db;
    const id = req.params.id;
    const _id = ObjectId.isValid(id) ? new ObjectId(id) : null;
    if (!_id) return res.status(400).json({ error: 'invalid id' });

    const result = await db.collection('orders').deleteOne({ _id });
    if (result.deletedCount === 0) return res.status(404).json({ error: 'not found' });

    res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    console.error('DELETE /api/orders/:id error', err);
    res.status(500).json({ error: 'failed to delete order' });
  }
});

module.exports = router;
