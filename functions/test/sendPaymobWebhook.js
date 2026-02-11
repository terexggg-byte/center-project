const https = require('https');
const http = require('http');
const crypto = require('crypto');

// Usage: node sendPaymobWebhook.js <url> <secret>
// Example: node sendPaymobWebhook.js http://localhost:5001/your-project/us-central1/paymobWebhook SECRET

const [,, url, secret] = process.argv;
if (!url || !secret) {
  console.error('Usage: node sendPaymobWebhook.js <url> <secret>');
  process.exit(1);
}

const body = {
  order: {
    id: 'order_test_1',
    merchant_order_id: 'app123_user456_monthly_' + Date.now(),
    amount_cents: 1000
  },
  success: true,
  id: 'pay_test_1'
};

const message = body.order.id + body.order.amount_cents + body.success + secret;
const signature = crypto.createHmac('sha256', secret).update(message).digest('hex');

const data = JSON.stringify(body);
const urlObj = new URL(url);
const isHttps = urlObj.protocol === 'https:';

const options = {
  hostname: urlObj.hostname,
  port: urlObj.port || (isHttps ? 443 : 80),
  path: urlObj.pathname + (urlObj.search || ''),
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
    'x-hmac-signature': signature
  }
};

const req = (isHttps ? https : http).request(options, (res) => {
  let resp = '';
  res.on('data', chunk => resp += chunk);
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Response:', resp);
  });
});

req.on('error', (e) => {
  console.error('Request error:', e);
});

req.write(data);
req.end();
