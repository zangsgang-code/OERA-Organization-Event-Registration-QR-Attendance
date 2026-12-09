/* ==========================================================================
   routes/auth.js — Base path /api/auth
   --------------------------------------------------------------------------
   POST /signup/student   create a student account (+ logs in)        201
   POST /signup/staff     create an officer or adviser account        201
   POST /login            { email, password, remember }               200
   POST /logout                                                       200
   GET  /me               { user } (null when logged out)             200
   PUT  /me               update profile                              200
   PUT  /password         { currentPassword, newPassword }            200
   POST /forgot           { email }  e-mails a reset link             200
   POST /reset            { token, password }                         200
   GET  /organizations    for the organizer sign-up form              200
   ========================================================================== */

import { Router } from "express";
import * as auth from "../controllers/authController.js";
import { requireRole } from "../middleware/auth.js";
import { loginLimiter, signupLimiter, forgotLimiter } from "../middleware/security.js";

const router = Router();

router.post("/signup/student", signupLimiter, auth.signupStudent);
router.post("/signup/staff", signupLimiter, auth.signupStaff);
router.post("/login", loginLimiter, auth.login);
router.post("/logout", auth.logout);
router.get("/me", auth.me);
router.put("/me", requireRole(), auth.updateProfile);
router.put("/password", requireRole(), auth.changePassword);
router.post("/forgot", forgotLimiter, auth.forgotPassword);
router.post("/reset", forgotLimiter, auth.resetPassword);
router.get("/organizations", auth.listOrganizations);

export default router;
