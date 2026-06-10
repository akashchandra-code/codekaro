const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const passport = require("passport");
const {authMiddleware} = require("../../middlewares/auth.middleware");
const {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  changePasswordValidator,
  validateResult,
} = require("./auth.validator");
const {
  registerUser,
  loginUser,
  getCurrentUser,
  logoutUser,
  updateUserProfile,
  changePassword,
  verifyOTP,
  resendOTP,
} = require("./auth.controller");

router.post("/register", registerValidator, validateResult, registerUser);

router.post("/login", loginValidator, validateResult, loginUser);

router.get("/me", authMiddleware, getCurrentUser);

router.patch(
  "/profile",
  authMiddleware,
  updateProfileValidator,
  validateResult,
  updateUserProfile,
);

router.get("/logout", authMiddleware, logoutUser);

router.patch(
  "/change-password",
  authMiddleware,
  changePasswordValidator,
  validateResult,
  changePassword,
);

router.post("/verify-otp", verifyOTP);

router.post('/resend-otp', resendOTP);

router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"], session: false })
);

router.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: "/login", session: false }),
  (req, res) => {
    const payload = { id: req.user._id };
    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRE || "1d",
    });

    const cookieOptions = {
      expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      httpOnly: true,
    };

    res.cookie("token", token, cookieOptions);
    res.redirect(process.env.FRONTEND_URL || "http://localhost:3000/dashboard");
  }
);


module.exports = router;
