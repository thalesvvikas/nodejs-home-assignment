const request = require('supertest');
const app = require('../src/app');
const { User, Task } = require('../src/models');
const jwt = require('jsonwebtoken');

describe('Task API', () => {
  let userToken;
  let adminToken;
  let userId;
  let adminId;

  beforeAll(async () => {
    // Create test users
    const user = await User.create({ username: 'testuser', password: 'password123', role: 'user' });
    const admin = await User.create({ username: 'admin', password: 'password123', role: 'admin' });
    userId = user.id;
    adminId = admin.id;
    userToken = jwt.sign({ id: user.id, username: user.username, role: user.role }, process.env.JWT_SECRET || 'test-secret');
    adminToken = jwt.sign({ id: admin.id, username: admin.username, role: admin.role }, process.env.JWT_SECRET || 'test-secret');
  });

  beforeEach(async () => {
    // Clean up tasks before each test
    await Task.destroy({ where: {}, force: true });
  });

  describe('GET /api/tasks', () => {
    it('should return 401 if no token provided', async () => {
      const res = await request(app).get('/api/tasks');
      expect(res.statusCode).toBe(401);
    });

    it('should return empty array for user with no tasks', async () => {
      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('tasks');
      expect(res.body).toHaveProperty('pagination');
      expect(res.body.tasks).toHaveLength(0);
    });

    it('should return user tasks with pagination', async () => {
      // Create test tasks
      await Task.create({ title: 'Task 1', userId, status: 'pending' });
      await Task.create({ title: 'Task 2', userId, status: 'in-progress' });
      await Task.create({ title: 'Task 3', userId, status: 'done' });

      const res = await request(app)
        .get('/api/tasks?page=1&limit=2')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks).toHaveLength(2);
      expect(res.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
    });

    it('should filter tasks by status', async () => {
      await Task.create({ title: 'Task 1', userId, status: 'pending' });
      await Task.create({ title: 'Task 2', userId, status: 'done' });
      await Task.create({ title: 'Task 3', userId, status: 'pending' });

      const res = await request(app)
        .get('/api/tasks?status=pending')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks).toHaveLength(2);
      expect(res.body.tasks.every(task => task.status === 'pending')).toBe(true);
    });

    it('should allow admin to see all tasks', async () => {
      // Create tasks for different users
      await Task.create({ title: 'User Task', userId, status: 'pending' });
      await Task.create({ title: 'Admin Task', userId: adminId, status: 'pending' });

      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks.length).toBeGreaterThanOrEqual(2);
    });

    it('should exclude soft-deleted tasks', async () => {
      const task = await Task.create({ title: 'Task 1', userId, status: 'pending' });
      await task.update({ deletedAt: new Date() });

      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks).toHaveLength(0);
    });
  });

  describe('POST /api/tasks', () => {
    it('should create a new task', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          title: 'New Task',
          description: 'Task description',
        });

      expect(res.statusCode).toBe(201);
      expect(res.body).toHaveProperty('id');
      expect(res.body).toHaveProperty('title', 'New Task');
      expect(res.body).toHaveProperty('description', 'Task description');
      expect(res.body).toHaveProperty('status', 'pending');
      expect(res.body).toHaveProperty('userId', userId);
    });

    it('should return 400 if title is missing', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          description: 'Task description',
        });

      expect(res.statusCode).toBe(400);
      expect(res.body).toHaveProperty('errors');
    });

    it('should return 401 if no token provided', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .send({
          title: 'New Task',
        });

      expect(res.statusCode).toBe(401);
    });
  });

  describe('PUT /api/tasks/:id', () => {
    let taskId;

    beforeEach(async () => {
      const task = await Task.create({ title: 'Test Task', userId, status: 'pending' });
      taskId = task.id;
    });

    it('should update a task', async () => {
      const res = await request(app)
        .put(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          title: 'Updated Task',
          status: 'in-progress',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('title', 'Updated Task');
      expect(res.body).toHaveProperty('status', 'in-progress');
    });

    it('should return 404 if task not found', async () => {
      const res = await request(app)
        .put('/api/tasks/99999')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          title: 'Updated Task',
        });

      expect(res.statusCode).toBe(404);
    });

    it('should return 403 if user tries to update another user task', async () => {
      const otherUser = await User.create({ username: 'otheruser', password: 'password123', role: 'user' });
      const otherTask = await Task.create({ title: 'Other Task', userId: otherUser.id });
      const otherToken = jwt.sign({ id: otherUser.id, username: otherUser.username, role: otherUser.role }, process.env.JWT_SECRET || 'test-secret');

      const res = await request(app)
        .put(`/api/tasks/${otherTask.id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          title: 'Updated Task',
        });

      expect(res.statusCode).toBe(403);
    });

    it('should allow admin to update any task', async () => {
      const res = await request(app)
        .put(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Admin Updated Task',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('title', 'Admin Updated Task');
    });
  });

  describe('DELETE /api/tasks/:id', () => {
    let taskId;

    beforeEach(async () => {
      const task = await Task.create({ title: 'Test Task', userId, status: 'pending' });
      taskId = task.id;
    });

    it('should soft delete a task', async () => {
      const res = await request(app)
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('message', 'Task deleted');

      // Verify task is soft deleted
      const deletedTask = await Task.findByPk(taskId);
      expect(deletedTask.deletedAt).not.toBeNull();
    });

    it('should return 404 if task not found', async () => {
      const res = await request(app)
        .delete('/api/tasks/99999')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(404);
    });

    it('should return 403 if user tries to delete another user task', async () => {
      const otherUser = await User.create({ username: 'otheruser2', password: 'password123', role: 'user' });
      const otherTask = await Task.create({ title: 'Other Task', userId: otherUser.id });

      const res = await request(app)
        .delete(`/api/tasks/${otherTask.id}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(403);
    });

    it('should allow admin to delete any task', async () => {
      const res = await request(app)
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toHaveProperty('message', 'Task deleted');
    });

    it('should not return soft-deleted task in GET requests', async () => {
      await request(app)
        .delete(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${userToken}`);

      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.tasks).toHaveLength(0);
    });
  });
});
