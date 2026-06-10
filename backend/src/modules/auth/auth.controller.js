const userModel = require("./user.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const sendEmail = require("../../utils/sendEmail");
const sendTokenResponse = (user, statusCode, res) => {
  const payload = { id: user._id };
  console.log("JWT_SECRET =", process.env.JWT_SECRET);
console.log("JWT_EXPIRE =", process.env.JWT_EXPIRE);
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "1d",
  });

  const cookieOptions = {
    expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    httpOnly: true,
  };

  user.password = undefined;

  res
    .status(statusCode)
    .cookie("token", token, cookieOptions)
    .json({
      success: true,
      user: {
        id: user._id,
        username: user.username,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        role: user.role,
      },
    });
};

exports.registerUser = async (req, res) => {
  try {
    const { username, name, email, password, avatar } = req.body;

    const existingUser = await userModel.findOne({
      $or: [{ email }, { username }],
    });

    if (existingUser) {
      if (!existingUser.isVerified && existingUser.email === email) {
        await userModel.findByIdAndDelete(existingUser._id);
      } else {
        return res.status(400).json({
          success: false,
          message: existingUser.email === email
            ? "Email is already registered"
            : "Username is already taken",
        });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");

    const user = await userModel.create({
      username,
      name,
      email,
      password: hashedPassword,
      avatar,
      authProvider: "local",
      verifyOtp: hashedOtp,
      otpExpire: Date.now() + 10 * 60 * 1000,
    });

    const message = `Your verification code is: ${otp}\nIt is valid for 10 minutes.`;

    try {
      await sendEmail({
        email: user.email,
        subject: "Verify Your Account",
        message,
      });

      res.status(200).json({
        success: true,
        message: "OTP sent to email",
      });
    } catch (error) {
      user.verifyOtp = undefined;
      user.otpExpire = undefined;
      await user.save();

      return res.status(500).json({
        success: false,
        message: "Email could not be sent",
      });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await userModel.findOne({ email }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }
    if(user.authProvider === "google"){
      return res.status(400).json({
        success: false,
        message:
          "This account was created using Google. Please sign in with Google.",
      });
    }
    if (!user.password) {
      return res.status(400).json({
        success: false,
        message:
          "This account was created using Google. Please sign in with Google.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    sendTokenResponse(user, 200, res);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error||"server error" });
  }
};

exports.getCurrentUser = async (req, res) => {
  return res.status(200).json({ user: req.user });
};

exports.logoutUser = async (req, res) => {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(400).json({ message: "No token found" });
  }
  res.clearCookie("token", {
    httpOnly: true,
    secure: true,
  });
  res.status(200).json({ message: "Logout successful" });
};

exports.updateUserProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.user.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (req.body.username && req.body.username !== user.username) {
      const usernameExists = await userModel.findOne({ username: req.body.username });
      if (usernameExists) {
        return res.status(400).json({ success: false, message: 'Username is already taken' });
      }
      user.username = req.body.username;
    }

    if (req.body.name) user.name = req.body.name;
    if (req.body.avatar) user.avatar = req.body.avatar;
    if (req.body.githubUrl !== undefined) user.githubUrl = req.body.githubUrl;

    await user.save();

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        username: user.username,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        githubUrl: user.githubUrl,
        role: user.role
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;

    const user = await userModel.findById(req.user.id).select('+password');

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (!user.password) {
      return res.status(400).json({ 
        success: false, 
        message: "This account uses Google Sign-In and does not have a local password." 
      });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);

    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect current password" });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);

    await user.save();

    res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Please provide email and OTP",
      });
    }

    const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");

    const user = await userModel.findOne({
      email,
      verifyOtp: hashedOtp,
      otpExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    user.isVerified = true;
    user.verifyOtp = undefined;
    user.otpExpire = undefined;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

exports.resendOTP = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Please provide an email address",
      });
    }

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Account is already verified. Please log in.",
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");

    user.verifyOtp = hashedOtp;
    user.otpExpire = Date.now() + 10 * 60 * 1000;
    
    await user.save();

    const message = `Your new verification code is: ${otp}\nIt is valid for 10 minutes.`;

    try {
      await sendEmail({
        email: user.email,
        subject: "Your New Verification Code",
        message,
      });

      res.status(200).json({
        success: true,
        message: "New OTP sent to email",
      });
    } catch (error) {
      user.verifyOtp = undefined;
      user.otpExpire = undefined;
      await user.save();

      return res.status(500).json({
        success: false,
        message: "Email could not be sent",
      });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

