const crypto = require('crypto');
const Razorpay = require('razorpay');

function isConfigured() {
  return !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function getPublicKey() {
  return (process.env.RAZORPAY_KEY_ID || '').trim();
}

function getClient() {
  if (!isConfigured()) return null;
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

async function createOrder({ amountPaise, currency, receipt, notes }) {
  const client = getClient();
  if (!client) {
    const err = new Error('Razorpay is not configured');
    err.code = 'RAZORPAY_NOT_CONFIGURED';
    throw err;
  }
  return client.orders.create({
    amount: amountPaise,
    currency: currency || 'INR',
    receipt: receipt.slice(0, 40),
    notes: notes || {}
  });
}

async function fetchOrder(orderId) {
  const client = getClient();
  if (!client) return null;
  return client.orders.fetch(orderId);
}

async function fetchPayment(paymentId) {
  const client = getClient();
  if (!client) return null;
  return client.payments.fetch(paymentId);
}

function verifyPaymentSignature(orderId, paymentId, signature) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || !orderId || !paymentId || !signature) return false;
  const body = orderId + '|' + paymentId;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
  } catch {
    return false;
  }
}

function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
  } catch {
    return false;
  }
}

module.exports = {
  isConfigured,
  getPublicKey,
  createOrder,
  fetchOrder,
  fetchPayment,
  verifyPaymentSignature,
  verifyWebhookSignature
};
