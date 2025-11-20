const { Queue } = require('bullmq');
const Redis = require('ioredis');

let emailQueue = null;
let connection = null;

const createRedisConnection = () => {
  return new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT) || 6379,
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {

      return null;
    },
    lazyConnect: true, 
    enableOfflineQueue: false,
  });
};

if (process.env.NODE_ENV !== 'test') {
  try {
    connection = createRedisConnection();
   
    connection.on('error', (err) => {
      console.warn('Redis connection error:', err.message);
      emailQueue = null;
    });
    
    connection.on('connect', () => {
      console.log('Redis connected successfully');
    });

    connection.connect().catch((err) => {
      console.warn('Redis connection failed, email queue disabled:', err.message);
      console.warn('To enable email notifications, please install and start Redis:');
      console.warn('  macOS: brew install redis && brew services start redis');
      console.warn('  Linux: sudo apt-get install redis-server && sudo systemctl start redis');
      emailQueue = null;
    });
    
    emailQueue = new Queue('email', { connection });
  } catch (err) {
    console.warn('Redis initialization failed, email queue disabled:', err.message);
    emailQueue = null;
  }
}

const addEmailJob = async (jobData) => {
  if (!emailQueue || !connection || connection.status !== 'ready') {
    return null;
  }
  
  try {
    return await emailQueue.add('send-email', jobData, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });
  } catch (err) {
    console.warn('Failed to add email job to queue:', err.message);
    return null;
  }
};

module.exports = { addEmailJob, emailQueue };

