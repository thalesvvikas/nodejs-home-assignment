require('dotenv').config();
const { sequelize } = require('./models');
const app = require('./app');

// Start email worker in production or when explicitly enabled (skip in test environment)
if (process.env.NODE_ENV !== 'test' && process.env.ENABLE_WORKER !== 'false') {
  try {
    const emailWorker = require('./workers/emailWorker');
    if (emailWorker) {
      console.log('Email worker started');
    } else {
      console.warn('Email worker not available (Redis connection required)');
      console.warn('The application will continue to work, but email notifications will be disabled.');
    }
  } catch (err) {
    console.warn('Email worker could not be started (Redis may not be available):', err.message);
    console.warn('The application will continue to work, but email notifications will be disabled.');
  }
}

const PORT = process.env.PORT || 4000;

(async () => {
  try {
    // Use alter: true in development to add missing columns without dropping data
    const syncOptions = process.env.NODE_ENV === 'production' ? {} : { alter: true };
    await sequelize.sync(syncOptions);
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('DB Connection failed:', err);
  }
})();