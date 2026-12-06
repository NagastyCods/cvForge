import { body } from 'express-validator';

const password = body('password')
  .isString()
  .isLength({ min: 8, max: 72 }).withMessage('Password must be 8–72 characters')
  .matches(/[A-Za-z]/).withMessage('Password needs a letter')
  .matches(/\d/).withMessage('Password needs a number');

export const registerRules = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name is required'),
  body('email').trim().isEmail().isLength({ max: 160 }).normalizeEmail(),
  password,
];

export const loginRules = [
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().notEmpty(),
];

export const forgotRules = [
  body('email').trim().isEmail().normalizeEmail(),
];

export const resetRules = [
  body('token').isString().isLength({ min: 20, max: 200 }),
  password,
];

export const verifyRules = [
  body('token').isString().isLength({ min: 20, max: 200 }),
];

export const resendRules = [
  body('email').trim().isEmail().normalizeEmail(),
];
