const { validationResult } = require('express-validator');
const authService = require('../services/authService');

exports.register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { username, password } = req.body;
    const user = await authService.register(username, password);
    const safeUser = user.get ? user.get({ plain: true }) : { ...user };
    delete safeUser.password;
    res.status(201).json({ message: 'User created', user: safeUser });
  } catch (err) { next(err); }
};

exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const token = await authService.login(username, password);
    res.json({ token });
  } catch (err) { next(err); }
};