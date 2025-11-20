const { validationResult } = require('express-validator');
const { Task, User } = require('../models');
const { addEmailJob } = require('../services/queueService');

exports.getTasks = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status;
    const offset = (page - 1) * limit;

    const whereClause = { deletedAt: null }; 
    if (req.user.role !== 'admin') {
      whereClause.userId = req.user.id;
    }
    if (status) {
      whereClause.status = status;
    }

    const { count, rows: tasks } = await Task.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
    });

    res.json({
      tasks,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (err) { next(err); }
};

exports.createTask = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { title, description, status } = req.body;
    const task = await Task.create({ title, description, status, userId: req.user.id });
    
    // Send email notification in background
    const user = await User.findByPk(req.user.id);
    await addEmailJob({
      to: user.username, 
      subject: 'Task Created',
      body: `Your task "${title}" has been created successfully.`,
    });
    
    res.status(201).json(task);
  } catch (err) { next(err); }
};

exports.updateTask = async (req, res, next) => {
  try {
    const task = await Task.findOne({ where: { id: req.params.id, deletedAt: null } });
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role !== 'admin' && task.userId !== req.user.id) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    
    const oldStatus = task.status;
    await task.update(req.body);
    
    if (req.body.status === 'done' && oldStatus !== 'done') {
      const user = await User.findByPk(task.userId);
      await addEmailJob({
        to: user.username, 
        subject: 'Task Completed',
        body: `Your task "${task.title}" has been marked as completed.`,
      });
    }
    
    res.json(task);
  } catch (err) { next(err); }
};

exports.deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findOne({ where: { id: req.params.id, deletedAt: null } });
    if (!task) return res.status(404).json({ message: 'Task not found' });
    if (req.user.role !== 'admin' && task.userId !== req.user.id) {
      return res.status(403).json({ message: 'Forbidden' });
    }
    await task.update({ deletedAt: new Date() });
    res.json({ message: 'Task deleted' });
  } catch (err) { next(err); }
};