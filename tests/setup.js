require('dotenv').config();
const { sequelize } = require('../src/models');

// Set default JWT_SECRET for tests if not provided
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-secret-key';
}

beforeAll(async () => {
  // Sync database before tests
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  // Close database connection after tests
  await sequelize.close();
});

