const { Worker } = require('bullmq');
const Redis = require('ioredis');

let connection = null;
let emailWorker = null;

try {
  connection = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
      // Don't retry if connection fails
      return null;
    },
    lazyConnect: true,
    enableOfflineQueue: false,
  });

  connection.on('error', (err) => {
    console.error('Email worker Redis connection error:', err.message);
  });

  connection.on('connect', () => {
    console.log('Email worker Redis connected');
  });

  // Try to connect
  connection.connect().catch((err) => {
    console.warn('Email worker: Redis connection failed:', err.message);
    console.warn('Email notifications will not be processed until Redis is available');
  });
} catch (err) {
  console.warn('Email worker: Failed to initialize Redis:', err.message);
}

// This is a placeholder email sending function
// In production, you would integrate with an email service like SendGrid, AWS SES, etc.
const sendEmail = async (to, subject, body) => {
  console.log(`[EMAIL] Sending email to: ${to}`);
  console.log(`[EMAIL] Subject: ${subject}`);
  console.log(`[EMAIL] Body: ${body}`);
  // Simulate email sending
  return new Promise((resolve) => {
    setTimeout(() => {
      console.log(`[EMAIL] Email sent successfully to: ${to}`);
      resolve();
    }, 1000);
  });
};

// Only create worker if Redis connection is available
if (connection) {
  try {
    emailWorker = new Worker(
      'email',
      async (job) => {
        const { to, subject, body } = job.data;
        await sendEmail(to, subject, body);
      },
      { connection }
    );

    emailWorker.on('completed', (job) => {
      console.log(`[WORKER] Email job ${job.id} completed`);
    });

    emailWorker.on('failed', (job, err) => {
      console.error(`[WORKER] Email job ${job.id} failed:`, err.message);
    });

    emailWorker.on('error', (err) => {
      console.error('[WORKER] Email worker error:', err.message);
    });
  } catch (err) {
    console.warn('Email worker: Failed to create worker:', err.message);
  }
}

module.exports = emailWorker;

